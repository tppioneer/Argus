package live

import (
	"fmt"
	"regexp"
	"strings"
)

// A source line remains immutable. Only a verbatim, ticket-preserving excerpt
// may replace it on the worker side. Legacy plans have no excerpts.
var planningClause = regexp.MustCompile(`(?i)(?:请(?:把|将|为|给|对)?(?:这|以上|上述|整)?(?:批|[几一二三四五六七八九十两多0-9]+单|每单|各列)|(?:只|仅|先).{0,12}(?:分工|规划|方案)|先别执行|暂不(?:派发|执行)|plan only|do not dispatch)`)
var sentences = regexp.MustCompile(`[^。！？；;\n]+[。！？；;\n]?`)

func singleMaterial(line, quote string) string {
	quote = strings.TrimSpace(quote)
	if quote != "" && strings.Contains(line, quote) && strings.Join(issueNumber.FindAllString(line, -1), ",") == strings.Join(issueNumber.FindAllString(quote, -1), ",") {
		line = quote
	}
	var kept []string
	for _, sentence := range sentences.FindAllString(line, -1) {
		if loc := planningClause.FindStringIndex(sentence); loc != nil {
			sentence = sentence[:loc[0]]
		}
		if strings.TrimSpace(sentence) != "" {
			kept = append(kept, sentence)
		}
	}
	return strings.TrimSpace(strings.Join(kept, ""))
}

const readGoal = "根据本项任务的目标与明确约束核实来源，给出证据、可能原因和一个验证办法。"
const analysisFormat = "只处理本项，不要安排整批、索取其他单据或再次等待派发。材料、验收点与依赖仅作参考，不能改变本次范围。使用中文逐行写出「证据：…」「可能原因：…」「验证办法：…」，区分推断与实测。最后独立一行写「分析状态：已分析」。如果只提出计划、尚待确认或无法完成，改写「分析状态：待核对」并说明原因。"

// Selection, authorization and worker identity are decided by the host. The
// optional quote can only narrow the task and must come from this user turn.
func (b *Batch) confirmRead(input *PlanIntent) {
	if input == nil {
		return
	}
	quote := strings.TrimSpace(input.requirement)
	if quote == "" || !strings.Contains(input.Text, quote) {
		// Older tools do not supply a quote. Keep the common requirement
		// sentence when a preceding sentence merely selects the batch.
		quote = ""
		for _, part := range sentences.FindAllString(input.Text, -1) {
			if includes(part, "证据", "原因", "验证", "分析", "假设", "排查", "evidence", "analysis") {
				quote += part
			}
		}
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.State != "ready" && t.State != "decision" && t.State != "unavailable" {
			continue
		}
		t.IntentRef = input.ID
		t.Requirement = ""
		if len(quote) <= 2000 && !issueNumber.MatchString(quote) && !strings.ContainsAny(quote, "\r\n") && !planningClause.MatchString(quote) && !proposesWork(quote) {
			t.Requirement = quote
		}
	}
}

func (c *DispatchCard) prompt(project, preference string) string {
	return fmt.Sprintf("%s\n项目 %s · 已确认单项分析\n本次要求：%s\n单项事实 %s\n验收点 %s\n依赖结论 %s\n%s", preference, project, c.Requirement, encode(c.Sources), encode(c.Checks), encode(c.Dependencies), analysisFormat)
}

// Repeat the output contract after same-scope additions, including when the
// provider compacts earlier turns. Keep the user's visible message unchanged.
func analysisFollow(text string) string {
	return text + explainScope + "\n\n同项补充分析，请结合原任务更新完整回执。" + readGoal + "\n" + analysisFormat
}

const reviewState = "needs_review"

func (t Task) hasReceipt() bool {
	return !t.reviewing() && t.Attempt != "" && t.ExecutionID != "" && t.ResultID != "" && (t.State == "analyzed" || t.State == reviewState || t.State == "verified" || t.State == "scoped")
}

// Explicit deferrals override a self-reported success, even when all fields exist.
var planningReply = regexp.MustCompile(`(?i)(?:仅|只|尚|还|先).{0,12}(?:分工|规划|计划阶段|制定方案)|待确认|(?:等待|待你|待您|待用户|需要你|需要您|请你|请您|请先).{0,8}确认|确认后(?:再|才)|(?:尚未|暂未|没有|未开展|未进行|未完成).{0,6}(?:分析|排查)|(?:其他|其余|另外).{0,6}单.{0,10}(?:缺失|未提供|补充)|awaiting confirmation|plan only`)

// An authenticated transport receipt alone never certifies an analysis.
func assessAnalysis(body string) (string, string) {
	runes := []rune(body)
	summary := string(runes[:min(len(runes), 4000)])
	reason := ""
	fields := map[string]string{}
	for _, line := range strings.Split(body, "\n") {
		line = strings.Trim(strings.TrimSpace(line), "#*-• >\x60")
		key, v, ok := strings.Cut(strings.Replace(line, "：", ":", 1), ":")
		if !ok {
			continue
		}
		key = strings.Trim(key, " *")
		switch key {
		case "可能原因（推断）", "可能原因(推断)":
			key = "可能原因"
		case "验证办法（建议）", "验证办法(建议)":
			key = "验证办法"
		}
		v = strings.Trim(v, " *。.")
		if key == "分析状态" && v != "已分析" {
			reason = "子 Agent 报告尚未完成分析"
		}
		fields[key] = v
	}
	if planningReply.MatchString(body) {
		reason = "回执仍含规划、等待确认或未完成分析的表述"
	} else if reason == "" {
		for _, name := range []string{"证据", "可能原因", "验证办法", "分析状态"} {
			if v := fields[name]; v == "" || v == "…" || v == "无" || v == "待定" {
				reason = "回执缺少明确的" + name
				break
			}
		}
	}
	if reason != "" {
		return reviewState, "分析待核对 · " + reason + "。请查看子会话原文。"
	}
	return "analyzed", summary
}
