package desk

import (
	"context"
	"time"
)

// Rememberer is a service that can look things up again. That of a phone
// cannot: what is remembered stays on the Mac.
type Rememberer interface {
	// Things are the matters, newest first; with the key of a person only
	// those with them.
	Things(ctx context.Context, who string) (Things, error)
	Thing(ctx context.Context, id string) (Thing, error)
	// Around is the map around one thing, or without a kind around what was in
	// mind of late. Its Centre is nil if shikigami is too old for a map.
	Around(ctx context.Context, kind, ref string) (Around, error)
	// Look finds matters, people, sessions, notes, dates and words, and asks no AI.
	Look(ctx context.Context, query string) (Hits, error)
	// Answer has an AI say it in one sentence from what was found, with an
	// empty text where that does not answer the question.
	Answer(ctx context.Context, query string) (Said, error)
}

// Memory is nil in a snapshot when shikigami is too old to have one.
type Memory struct{}

type Things struct {
	Months  []string // Calendar months of visible phone results on the paired Mac.
	Matters []Thing
	Total   int
	// Pair may be one matter, which only the user can tell; nil if there is
	// nothing to ask.
	Pair *Pair
}

type Pair struct {
	ID   string
	A, B struct {
		ID, Title, Outcome string
		To                 time.Time
	}
}

// Thing is a matter over all its days.
type Thing struct {
	ID, Title, Outcome string
	State              string // done, open or waits
	Waits              string // for whom
	Quiet              bool   // nothing was heard of it for long, and it is not over
	Circle             Circle
	From, To           time.Time
	People             []Someone
	Steps              []Turn
	Newer              string // chat or recording, only when their summaries differ
	MeetingChanged     bool
	FollowUp           []Whence
	Links              []Tie
	Words              []Tie // words and projects
	Origins            []Whence
}

type Someone struct{ ID, Name string }

// Whence is where something that is remembered comes from. What is not known is
// empty.
type Whence struct {
	Kind string // recording, chat, mail, session, note, report, import or user
	App  string
	Name string
	Who  string // who said it; the user is "me"
	At   Moment
	// Exact is false when only the time it was written down is known.
	Exact *bool
	Place string
	Made  string // said: their own words; ai: put together by an AI; user
	// Ref is as in a Tie, and ID opens a session.
	Ref, ID string
}

// Turn is what came of it on one day.
type Turn struct {
	// ID is what SplitThing takes. Apart: it can be taken out.
	ID          string
	Apart       bool
	At          time.Time
	Text, Where string
	App, Chat   string
	Session     string
	SessionName string
}

// Tie is something that belongs to a matter, and why.
type Tie struct {
	Kind string // person, session, chat, note or date
	// Ref is what Untie takes, ID what opens it, empty for what is gone.
	Ref, ID, App, Name string
	At                 time.Time
	Why                string // with, named, asked, worked, cited, agreed or about
}

// Around is something in the middle, what belongs to it, and further out what
// that brings to mind.
type Around struct {
	Centre    *Mote
	Near, Far []Mote
	// Rest is what belongs there as well and finds no room, and More how many
	// that are, which may be more than Rest has.
	Rest []Mote
	More int
	// Dropped are the words that the user does not want.
	Dropped []Term
}

// Mote is something on the map.
type Mote struct {
	Kind string // matter, person, word, project, date, note, session or chat
	// Ref brings it to the middle, ID opens it.
	Ref, ID, Name string
	N             int    // how many matters it is in
	Line          string // what came of it, or what it is
	State, Waits  string // of a matter, as a Thing has them
	Origins       []Whence
	At            Moment
	// Of a word in the middle: others that often come along, and what else is
	// called the same, by the user's choice.
	With  []string
	Also  []Term
	Tie   Bond    // to the middle, of those near
	Of    []Bond  // to those near, of those further out
	Close float32 // 0 to 1
}

// Bond is why two things on the map are linked.
type Bond struct {
	I   int    // which of those near
	Why string // as in a Tie, or topic, given, project, titled, written, recent or together
	N   int    // in so many matters together
	At  Moment
}

// Term is a word by what it was called.
type Term struct{ Ref, Name string }

// Hit is something that was found.
type Hit struct {
	Kind, Ref, Title, Line string
	At                     Moment
	// Weak: only one word of the question fits.
	Weak    bool
	Origins []Whence
}

type Hits struct{ Hits []Hit }

type Said struct {
	Text string
	From []Hit
}

// Moment is a time that may be missing.
type Moment struct{ time.Time }

func (m *Moment) UnmarshalJSON(b []byte) error {
	if string(b) == `""` {
		return nil
	}
	return m.Time.UnmarshalJSON(b)
}

const (
	// NameThing calls a matter what is in Text; empty takes that back.
	NameThing Verb = "mm-name"
	// Untie parts what is of the kind in Tag and has the ref in Text from it.
	Untie Verb = "mm-cut"
	// ForgetThing takes a matter out for good.
	ForgetThing Verb = "mm-forget"
	// SameThing says that the two of a Pair are one matter, OtherThing that
	// they are not. SameThing takes OtherThing and SplitThing back: then its ID
	// is that of the pair, or of the day and the matter with a colon between.
	SameThing  Verb = "mm-same"
	OtherThing Verb = "mm-two"
	// NameWord calls a word what is in Text, which may be another word: then the
	// two are one. DropWord takes it off the map for good, and KeepWord takes
	// either back.
	NameWord Verb = "mm-word"
	DropWord Verb = "mm-drop"
	KeepWord Verb = "mm-keep"
	// SplitThing makes the day in Text a matter of its own.
	SplitThing Verb = "mm-split"
)

// PhoneReader returns only the summary fields of daily matters, on demand.
type PhoneReader interface {
	PhoneMatters(context.Context, string, string, int) (Things, error)
}

// PhoneLibrary reads one projection at a time. The full Rememberer service,
// including sources on disk and original messages, is never forwarded.
type PhoneLibrary interface {
	Library(ctx context.Context, by, key, kind, query string, from int) (LibraryPage, error)
}

// LibraryPage holds exactly one result. Decode the selected member separately:
// Thing.From is a timestamp, whereas Said.From contains citations.
type LibraryPage struct {
	Things
	Thing
	Around
	Hits
	Said
}

// PhoneEditor is separate from Do. A paired phone cannot issue desktop actions.
type PhoneEditor interface {
	EditPhone(context.Context, Action) (*Question, error)
}

// MemoryRange uses zero-based pages and inclusive local dates of last activity.
// Empty dates select all time.
type MemoryRange struct {
	Page  int    `json:"page"`
	Start string `json:"start"`
	End   string `json:"end"`
}

type MemoryHistory struct {
	MemoryRange
	Pages int
}

type HistoryPage struct {
	Things
	History *MemoryHistory // nil when an older service ignored the range
}

type HistoryReader interface {
	HistoryThings(context.Context, string, MemoryRange) (HistoryPage, error)
}
