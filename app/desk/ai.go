package desk

import (
	"slices"
	"time"
)

// AI is the program that reads and writes for the user: one of those found on
// the Mac.
type AI struct {
	// On is the ID of the one that gets the next text, Name what it is called;
	// empty when there is none. Model is the one the user picked; without it the
	// program takes the one in its own settings.
	On, Name, Model string
	// Chosen: by the user, not taken because it was there.
	Chosen bool
	// Old is set when it is too old to be confined: its version, and the least
	// that would do, empty where that is not known.
	Old   *struct{ Version, Least string }
	Found []FoundAI
	// Small is the smaller model of this AI that can do the daily report, dates
	// and mail; empty when there is none to choose. Saves: it does.
	Small string
	Saves bool
	// Sorter does the daily report, dates, mail and the first pass over the
	// chats; nil from an older Shikigami, where Small and Saves tell.
	Sorter *SorterAI
	// Refused are models the user picked that the account may not use now.
	Refused []struct{ Name, Model string }
	// Sort is what becomes of a message for which no rule names a session and
	// a model does: "auto", "hint" or "off". Empty: an older Shikigami.
	Sort string
	// Spare writes the replies while the allowance of this one is used up; nil
	// where the user named none. Since is set while it does.
	Spare *SpareAI
	// Spent is what the questions in the background took; nil from an older
	// Shikigami.
	Spent *AISpent
}

// SpareAI is the second one.
type SpareAI struct {
	ID, Name, Model string
	Since           time.Time
}

// SorterAI is who sorts and finds. Without a Model it is the small one of that
// AI, or with Own the one that it has anyway.
type SorterAI struct {
	ID, Name, Model string
	Own             bool
}

// Offer is a model to choose, with its Kind: top, strong, even or quick.
type Offer struct{ ID, Name, Kind string }

// AISpent is what the AI was asked for the user, today and in the last seven
// days, the feature that took most first.
type AISpent struct {
	Today struct {
		AISum
		// Top is the feature that took most.
		Top string
	}
	Week []AIFor
}

// AISum is N questions. For Unknown of them the AI did not say what they took,
// so they are not in Tokens.
type AISum struct{ N, Tokens, Unknown int }

// AIFor is one feature, with the AIs and models that it asked.
type AIFor struct {
	AISum
	For  string
	With []string
}

type FoundAI struct {
	ID, Name string
	// Ready: signed in, or running with a model.
	Ready bool
	// Why it is not ready: signin, key (Lacks names the variable that is not
	// there), keychain (its login is out of reach) or failed (it could not be
	// found out, Lacks is what the program said). Empty: just not signed in.
	Why, Lacks string
	// Models are those of a server on this Mac.
	Models []string
	// Offers are those that a program lists for this account. Own is the one in
	// its settings, Light its small one; empty where that is not known.
	Offers     []Offer
	Own, Light string
}

const (
	// UseAI has the one with the ID read and write from now on, with the model
	// in Text.
	UseAI Verb = "ai-set"
	// SmallAI has the small model sort and find, or not: Text is "on" or "off".
	SmallAI Verb = "ai-small"
	// SortWith has the AI with the ID sort and find, with the model in Text:
	// empty for its small one, OwnModel for the one that it has anyway.
	SortWith Verb = "ai-tidy"
	// UseSpare names the second one, with the model in Text; no ID for none.
	// SpareIn lets it write in the chat with the ID, or not: Text is "on" or "off".
	UseSpare Verb = "ai-spare"
	SpareIn  Verb = "ch-spare"
	// SortBy has Text "auto", "hint" or "off", see AI.Sort.
	SortBy Verb = "ai-sort"
	// LookAI looks again for what is there.
	LookAI Verb = "ai-look"
)

// OwnModel stands for the model that an AI has without the user's choice here.
const OwnModel = "="

// Signs tells whether SignInAI can help this one.
func (x FoundAI) Signs() bool {
	return !x.Ready && x.Why != "key" && (x.ID == "codex" || x.ID == "claude" || x.ID == "agy")
}

// Lacking is the one in use when it is not ready, or where none is in use the
// first that says what it lacks.
func (a *AI) Lacking() (FoundAI, bool) {
	if a == nil {
		return FoundAI{}, false
	}
	if x, ok := a.Of(a.On); ok {
		return x, !x.Ready
	}
	i := slices.IndexFunc(a.Found, func(x FoundAI) bool { return x.Why != "" })
	if i < 0 {
		return FoundAI{}, false
	}
	return a.Found[i], true
}

// Usable tells that one is in use and ready.
func (a *AI) Usable() bool {
	x, ok := a.Of(a.On)
	return ok && x.Ready
}

// Of returns the one with an ID.
func (a *AI) Of(id string) (FoundAI, bool) {
	if a == nil {
		return FoundAI{}, false
	}
	i := slices.IndexFunc(a.Found, func(x FoundAI) bool { return x.ID == id })
	if i < 0 {
		return FoundAI{}, false
	}
	return a.Found[i], true
}
