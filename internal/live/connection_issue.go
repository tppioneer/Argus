package live

import (
	"encoding/json"
	"time"
)

// Deliberately exclude server messages and account data from persistent diagnostics.
type ConnectionIssue struct {
	Execution, Method, Kind string
	Code                    int
	ElapsedMs               int64
	Unsent                  bool
	Worker                  bool
}

func (a *session) accountIssue(w waiting, kind string, raw json.RawMessage) string {
	var response struct{ Code int }
	_ = json.Unmarshal(raw, &response)
	d := &ConnectionIssue{Execution: a.ExecutionID, Method: w.method, Kind: kind, Code: response.Code, ElapsedMs: time.Since(w.started).Milliseconds(), Worker: a.TaskID != ""}
	for _, it := range a.Items {
		if it.Role == "user" && it.ExecutionID == d.Execution && it.State == "prepared" {
			d.Unsent = true
			break
		}
	}
	a.ConnectionIssue = d
	return d.Notice()
}
func (d ConnectionIssue) Notice() string {
	msg := "读取 Codex 账号失败"
	if d.Worker {
		msg = "子 Agent " + msg
	}
	category := map[string]string{"host_timeout": "（连接超时）", "process_exit": "（进程退出）", "rpc": "（服务返回错误）"}[d.Kind]
	if d.Unsent {
		msg += "，任务尚未发送"
	}
	return msg + category + "。请检查登录和网络后手动重试。"
}
