package live

import "errors"

// Installation help is available before any project or session exists.
// Accept a product ID only. Conversation links still require OpenReference.
var agentGuides = map[string]string{
	"codex":    "https://github.com/openai/codex#quickstart",
	"opencode": "https://opencode.ai/docs/",
	"dsh":      "https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md",
	"agy":      "https://antigravity.google/product/antigravity-cli",
	"zcode":    "https://github.com/zai-org/ZCode#readme",
}

func (s *Service) OpenAgentGuide(product string) error {
	url, ok := agentGuides[product]
	if !ok {
		return errors.New("找不到该程序的官方安装文档")
	}
	p, err := s.Preferences()
	if err != nil {
		return err
	}
	return launchReference(url, p.Web == "chrome", true)
}
