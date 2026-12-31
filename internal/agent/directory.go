package agent

// Directory is a presentation snapshot. Actions are candidates, not grants.
// No process factories, configuration paths or runtime handles cross Wails.
type Directory struct {
	SchemaVersion int
	Products      []Product
}

type Product struct {
	ProductID, Name, Vendor, IconKey, Guide string
	Channels                                []Channel
}

type Channel struct {
	ChannelID, Label, Protocol string
	Actions                    []string
}
