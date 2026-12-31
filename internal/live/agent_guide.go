package live

import "errors"

// Installation help is available before any project or session exists.
// Accept a product ID only. Conversation links still require OpenReference.
func (s *Service) OpenAgentGuide(product string) error {
	var url string
	for _, p := range directory().products {
		if p.id == product {
			url = p.guide
			break
		}
	}
	if url == "" {
		return errors.New("找不到该程序的官方安装文档")
	}
	p, err := s.Preferences()
	if err != nil {
		return err
	}
	return launchReference(url, p.Web == "chrome", true)
}
