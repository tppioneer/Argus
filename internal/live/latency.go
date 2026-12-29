package live

import "time"

// Durations are cumulative from dispatch. Only the originating window knows
// when its command was submitted. No wall clock or message content is logged.
type TurnLatency struct {
	Command, CheckPath                string
	CheckMs, HostMs                   int64
	PreparedMs, SubmitMs, FirstTextMs int64
}
type turnTiming struct {
	TurnLatency
	entered   time.Time
	execution string
}
