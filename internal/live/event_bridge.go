package live

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

// An explicit local pairing action. No token in EventSources, URLs or SQLite.
type BridgePair struct{ Endpoint, Token string }

func (s *Service) pairEventBridge(id string, revision int) (BridgePair, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return BridgePair{}, unavailable
	}
	v, e := loadEventSource(s.db, id)
	p := s.producers[id]
	if e != nil || !v.Enabled || v.Runtime != "bridge" || v.Revision != revision || p == nil || p.endpoint == "" {
		return BridgePair{}, stale
	}
	var secret [32]byte
	if _, e = rand.Read(secret[:]); e != nil {
		return BridgePair{}, e
	}
	p.token = hex.EncodeToString(secret[:])
	return BridgePair{p.endpoint, p.token}, nil
}
func (s *Service) serveBridge(ctx context.Context, v EventSource, p *sourceProcess) {
	ln, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return
	}
	addr := ln.Addr().String()
	s.mu.Lock()
	p.endpoint = "http://" + addr + "/events"
	p.health = "观察中 · 等待本机外挂"
	s.mu.Unlock()
	srv := &http.Server{ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second, WriteTimeout: 10 * time.Second, IdleTimeout: 15 * time.Second, MaxHeaderBytes: 8192}
	srv.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" || r.Host != addr || r.URL.RequestURI() != "/events" || r.Header.Get("Origin") != "" {
			w.WriteHeader(403)
			return
		}
		s.mu.Lock()
		token := p.token
		s.mu.Unlock()
		if token == "" || subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+token)) != 1 {
			w.WriteHeader(401)
			return
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 128<<10))
		dec.DisallowUnknownFields()
		var msg sourceEvent
		if dec.Decode(&msg) != nil || dec.Decode(new(any)) != io.EOF {
			w.WriteHeader(400)
			return
		}
		ack, e := s.acceptSource(ctx, v, p, msg, token)
		if e != nil {
			w.WriteHeader(409)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(ack)
	})
	stop := context.AfterFunc(ctx, func() { srv.Close() })
	defer stop()
	_ = srv.Serve(ln)
}

// Return only the path. The private pairing payload is protected by DPAPI.
func (s *Service) PairEventBridge(id string, revision int) (string, error) {
	pair, e := s.pairEventBridge(id, revision)
	if e != nil {
		return "", e
	}
	encrypted, e := protectPair(encode(pair))
	if e != nil {
		return "", e
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.producers[id]
	if s.closed || p == nil || p.token != pair.Token {
		return "", stale
	}
	dir := filepath.Join(filepath.Dir(s.directory), "plugins", id)
	if os.MkdirAll(dir, 0700) != nil {
		return "", unavailable
	}
	path := filepath.Join(dir, "pair.bin")
	if os.WriteFile(path, encrypted, 0600) != nil {
		return "", unavailable
	}
	return path, nil
}
