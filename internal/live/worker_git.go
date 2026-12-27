package live

import (
	"context"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// Rebuild ownership from the sequence of tool effects, never from the
// model's summary or from all changes found on the branch.
func workerFiles(dir string, facts []WorkerFact) ([]gitFile, WorkerFact) {
	type pathState struct {
		before, after string
		other         bool
	}
	edits := map[string]pathState{}
	var check WorkerFact
	record := func(path, before, after string) {
		v, ok := edits[path]
		if !ok {
			v.before = before
		} else if v.after != before {
			v.other = true
		}
		v.after = after
		edits[path] = v
		check = WorkerFact{}
	}
	for _, f := range facts {
		switch f.Tool {
		case "repo_edit":
			record(f.Path, f.Before, f.After)
		case "repo_move":
			record(f.Path, f.Before, "")
			record(f.Destination, "", f.After)
		case "repo_remove":
			record(f.Path, f.Before, "")
		case "repo_test":
			check = f
		}
	}
	if check.Exit != 0 || check.Snapshot == "" || check.Image == "" || len(edits) == 0 {
		return nil, WorkerFact{}
	}
	current, err := projectTar(dir, io.Discard)
	if err != nil || current != check.Snapshot {
		return nil, WorkerFact{}
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, WorkerFact{}
	}
	defer root.Close()
	var files []gitFile
	for path, v := range edits {
		if v.other || v.before == v.after || !projectSource(path) {
			continue
		}
		// Existing files must match the checked-out HEAD baseline including
		// Git's checkout filters. No staged changes or inherited edits.
		if _, e := gitAt(dir, "diff", "--cached", "--quiet", "--", path); e != nil {
			continue
		}
		before, e := gitOutput(dir, "show", "HEAD:"+path)
		if v.before == "" {
			if e == nil {
				continue
			}
			if _, err := gitAt(dir, "check-ignore", "-q", "--", path); err == nil {
				continue
			}
		} else if e != nil || digest([]byte(before)) != v.before && digest([]byte(strings.ReplaceAll(normalizeSource(before), "\n", "\r\n"))) != v.before {
			continue
		}
		data, _, e := sourceBytes(root, path)
		if v.after == "" {
			if !os.IsNotExist(e) {
				continue
			}
		} else if e != nil || digest(data) != v.after {
			continue
		}
		files = append(files, gitFile{path, string(data)})
	}
	sort.Slice(files, func(i, j int) bool { return files[i].path < files[j].path })
	return files, check
}

func verifyDelivery(dir string, f *WorkerFact) bool {
	if f.Snapshot == "" {
		return true
	}
	var recheck WorkerFact
	_, err := isolatedTest(context.Background(), dir, f.Check, &recheck)
	if err != nil || recheck.Exit != 0 || recheck.Image != f.Image || recheck.Snapshot == "" {
		return false
	}
	f.Snapshot = recheck.Snapshot
	return true
}

// Inspect an independent checkout of the actual commit. Hooks, checkout
// filters, or other uncommitted files can change the tested contents.
func confirmedWorkerTree(dir, parent string, r *GitReceipt, files []gitFile) bool {
	if parent == "" || r.Commit == "" {
		return false
	}
	parents, e := gitAt(dir, "show", "-s", "--format=%P", r.Commit)
	if e != nil || parents != parent {
		return false
	}
	delta, e := gitOutput(dir, "diff", "--no-renames", "--name-only", "-z", parent, r.Commit, "--")
	if e != nil {
		return false
	}
	names := strings.Split(strings.TrimSuffix(delta, "\x00"), "\x00")
	if len(names) != len(files) {
		return false
	}
	for i, f := range files {
		if names[i] != f.path {
			return false
		}
	}
	tmp, e := os.MkdirTemp("", "argus-confirm-*")
	if e != nil {
		return false
	}
	defer os.RemoveAll(tmp)
	tree := filepath.Join(tmp, "tree")
	if _, e = gitAt(dir, "worktree", "add", "--detach", tree, r.Commit); e != nil {
		return false
	}
	defer gitAt(dir, "worktree", "remove", "--force", tree)
	h, e := projectTar(tree, io.Discard)
	if e != nil {
		return false
	}
	return h == r.Verification.Snapshot || verifyDelivery(tree, r.Verification)
}
