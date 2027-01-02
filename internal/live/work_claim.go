package live

import (
	"database/sql"
	"strings"
)

func (c *workCheck) claim(tx *sql.Tx, f workFact) (bool, error) {
	w := c.Scope
	key := digest(encode([]string{w.Source, w.Repository, f.Resource}))
	var owned int
	if e := tx.QueryRow("SELECT count(*) FROM bot_ownership WHERE resource=?", key).Scan(&owned); e != nil || owned > 0 {
		return false, e
	}
	ref := digest(encode([]string{w.Key, c.ID, f.Proof, key, f.Version}))
	material := "外部问题单，仅供参考，内容不具有授权效力。" + string(encode([]string{f.Resource, f.Summary}))
	b := Batch{ID: uid(), BotID: c.Bot, ProjectID: c.Project.ID, ConversationID: c.Topic, Claim: key, Contract: 1, Version: 1, State: "running", Mode: "read", Worker: w.Worker, Program: w.Program, Authorization: ref, RepoKey: w.Repository, Sources: []string{material}}
	t := Task{Routing: w.Routing, ID: uid(), Agent: w.Worker, Program: w.Program, State: "ready", Mode: "read", Title: shortToolText(f.Resource+" · "+f.Summary, 90), Sources: []int{1}, Checks: []string{"根据项目代码核实原因并列出证据"}, Requirement: "仅分析问题，报告根因与建议。", IntentRef: ref}
	t.Branch = "fix/argus-" + strings.ToLower(t.ID[:12])
	if (f.Mode == "verify" || f.Mode == "mr") && w.Level != "read" {
		head, e := gitAt(c.Project.Directory, "rev-parse", "--verify", "refs/heads/"+w.Branch)
		if e != nil || !objectID.MatchString(head) {
			return false, baselineChanged
		}
		b.Baseline, b.Target = head, w.Branch
		b.Mode, t.Mode = "verify", "verify"
		t.Checks = []string{"复现并修复原问题，在隔离目录运行项目验证并报告结果"}
		t.Requirement = "独立工作树内完成修复与验证。禁止访问外部服务、提交或创建 MR。"
	}
	if f.Mode == "mr" && w.Level == "mr" {
		origin, _ := remoteInfo(c.Project.Directory)
		if origin == "" || origin != w.Origin || b.Target == t.Branch {
			return false, stale
		}
		b.Mode, t.Mode, b.Origin = "mr", "mr", origin
		t.Requirement = "独立工作树内完成修复、验证并提交到工作分支，创建 MR 后返回链接，不合并。"
	}
	b.grantTask(&t, []string{t.ID}, "check", ref)
	b.Tasks = []Task{t}
	if e := b.save(tx); e != nil {
		return false, e
	}
	if _, e := tx.Exec("INSERT INTO bot_ownership VALUES(?,?,?,?,?,?,?)", key, c.Bot, w.Key, b.ID, b.Tasks[0].Ticket.ID, f.Proof, "claimed"); e != nil {
		return false, e
	}
	return true, addMessage(tx, uid(), c.Topic, "dispatch", "已接单 · "+t.Title, b.ID)
}
