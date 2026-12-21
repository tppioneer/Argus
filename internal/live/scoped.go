package live

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

type CheckRun struct {
	Command, Output string
	Exit, Passed    int
	Failed          []string
	Complete        bool
}
type Comparison struct {
	Name                    string
	Baseline, Related, Full CheckRun
	Existing, Added         []string
	Note                    string
}

var tapSuccess = regexp.MustCompile(`(?m)^[ \t]*ok [0-9]+ - ([^\r\n]+)`)
var tapFailure = regexp.MustCompile(`(?m)^[ \t]*not ok [0-9]+ - ([^\r\n]+)`)
var tapTotals = regexp.MustCompile(`(?m)^# (pass|fail|cancelled) ([0-9]+)\r?$`)
var objectID = regexp.MustCompile(`^(?:[a-f0-9]{40}|[a-f0-9]{64})$`)

// Independent objects and no shared refs or worktree administrative files.
func temporaryCheckout(repo, commit string, use func(string) error) error {
	if !objectID.MatchString(commit) {
		return baselineChanged
	}
	parent, e := os.MkdirTemp("", "argus-check-")
	if e != nil {
		return e
	}
	defer os.RemoveAll(parent)
	dir := filepath.Join(parent, "repo")
	if _, e = gitAt(repo, "clone", "--no-hardlinks", "--no-checkout", "--", repo, dir); e != nil {
		return e
	}
	if _, e = gitAt(dir, "checkout", "--detach", commit); e != nil {
		return e
	}
	return use(dir)
}

func nodeCheck(ctx context.Context, dir, program, name string) CheckRun {
	args := []string{"--test", "--test-reporter=tap"}
	if name != "" {
		args = append(args, "--test-name-pattern="+regexp.QuoteMeta(name))
	}
	out, exit, err := executeCheck(ctx, dir, program, args)
	r := CheckRun{Command: program + " " + strings.Join(args, " "), Output: out, Exit: exit}
	for _, m := range tapFailure.FindAllStringSubmatch(out, -1) {
		r.Failed = append(r.Failed, m[1])
	}
	totals := map[string]int{}
	for _, m := range tapTotals.FindAllStringSubmatch(out, -1) {
		totals[m[1]], _ = strconv.Atoi(m[2])
	}
	r.Passed = totals["pass"]
	r.Complete = ctx.Err() == nil && len(totals) == 3 && totals["cancelled"] == 0 && totals["fail"] == len(r.Failed) && r.Passed+len(r.Failed) > 0 && (err == nil && exit == 0 && len(r.Failed) == 0 || exit == 1 && len(r.Failed) > 0)
	if name != "" && r.Passed > 0 {
		matched := false
		for _, m := range tapSuccess.FindAllStringSubmatch(out, -1) {
			if strings.Contains(m[1], name) && !strings.Contains(m[1], " # SKIP") && !strings.Contains(m[1], " # TODO") {
				matched = true
				break
			}
		}
		r.Complete = r.Complete && matched
	}
	return r
}
func (r CheckRun) passed() bool { return r.Complete && r.Exit == 0 && r.Passed > 0 }
func compareTests(ctx context.Context, repo, dir string, x Change) (*Comparison, string) {
	c := &Comparison{Name: x.TestName}
	e := temporaryCheckout(repo, x.Commit, func(tmp string) error {
		c.Baseline = nodeCheck(ctx, tmp, x.Program, "")
		return nil
	})
	if e != nil {
		c.Baseline = CheckRun{Exit: -1, Output: "基线检出失败，无法比较"}
	}
	c.Related = nodeCheck(ctx, dir, x.Program, x.TestName)
	c.Full = nodeCheck(ctx, dir, x.Program, "")
	failures := map[string]int{}
	if c.Baseline.Complete && c.Full.Complete {
		for _, f := range c.Baseline.Failed {
			failures[f]++
		}
		for _, f := range c.Full.Failed {
			if failures[f] > 0 {
				c.Existing = append(c.Existing, f)
				failures[f]--
			} else {
				c.Added = append(c.Added, f)
			}
		}
	}
	switch {
	case ctx.Err() != nil:
		c.Note = "验证已停止"
		return c, "stopped"
	case !c.Related.passed():
		c.Note = "相关测试未通过或未命中"
	case !c.Full.Complete || !c.Baseline.Complete:
		c.Note = "测试记录不完整，请核对基线和全量输出"
	case len(c.Added) > 0:
		c.Note = "发现新增失败"
	case c.Full.Passed+len(c.Full.Failed) < c.Baseline.Passed+len(c.Baseline.Failed):
		c.Note = "全量用例数减少，请核对"
	case c.Full.passed():
		c.Note = "相关及全量测试通过"
		return c, "verified"
	default:
		c.Note = "相关通过，仍有基线失败 · 待集成"
		return c, "scoped"
	}
	return c, "failed"
}
func (c Comparison) description() string {
	var line strings.Builder
	fmt.Fprintf(&line, "%s · %s\n", c.Name, c.Note)
	for i, r := range []CheckRun{c.Baseline, c.Related, c.Full} {
		fmt.Fprintf(&line, "%s · %s · 退出码 %d · 通过 %d · 失败 %v\n", []string{"基线", "相关", "本树全量"}[i], r.Command, r.Exit, r.Passed, r.Failed)
	}
	if c.Full.Complete && c.Baseline.Complete {
		fmt.Fprintf(&line, "仍有基线失败 %v · 新增失败 %v\n", c.Existing, c.Added)
	}
	return line.String()
}

var invalidTest = errors.New("请填写 1 至 120 字的 Node 测试名称片段")
