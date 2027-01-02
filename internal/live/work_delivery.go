package live

// Read projection for previous review receipts. No replay.
type replyWork struct {
	MR      string `json:"mr"`
	Comment string `json:"comment"`
	Version string `json:"version"`
	Commit  string `json:"commit"`
	Request string `json:"requestId"`
	Message string `json:"message"`
}
