package desk

import (
	"context"
	"time"
)

// Plugins are the programs that the user added in their own terminal, to take
// over complex work. They are only shown here: adding one, removing one and
// the yes to a run have their own places.
type Plugins struct {
	// Broken: the list cannot be read.
	Broken bool
	Items  []Plugin
	// Runs are the last ones, newest first.
	Runs []PluginRun
}

type Plugin struct {
	Name, Path string
	// Ready is false once it is not what the user added any more.
	Ready bool
	// About and When are the plugin's own words.
	About, When string
}

// PluginRun is one piece of work. State is starting, accepted, completed,
// failed, unknown or damaged, and a damaged one has no Plugin and no Title.
type PluginRun struct {
	ID, Plugin, Title, State string
	At                       time.Time
	// Result: something came back.
	Result bool
}

// PluginResult is what a plugin wrote: text to look at.
type PluginResult struct{ Text string }

// PluginReader is a service that has the results. That of a phone has not.
type PluginReader interface {
	PluginResult(ctx context.Context, run string) (PluginResult, error)
}
