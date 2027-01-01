package desk

import "time"

// Recordings are the recorded conversations that an app on the Mac has written
// summaries of, for the user to have read.
type Recordings struct {
	// Shown says that List is there to choose from.
	Shown bool
	// App is wetype when all of them are from there, else empty.
	App string
	// Count is how many there are, Fresh how many were not read as they are now,
	// Waiting how many have no summary yet, and Ticked how many the user chose.
	Count, Fresh, Waiting, Ticked int
	// Auto: new ones are read by themselves. Synced: their summaries go to the
	// user's repository with the notes.
	Auto, Synced bool
	Doing        *RecordingsDoing
	Trouble      *NotesTrouble // What is list, update, read, ai, skip or local
	List         []Recording
}

// RecordingsDoing is what goes on: list, update or read; then N of Of are read.
type RecordingsDoing struct {
	What  string
	N, Of int
	Title string
}

type Recording struct {
	ID, App, Title string
	// At is when it began, or without Exact only when its summary was made.
	At      time.Time
	Exact   bool
	Seconds float64
	Place   string
	// State is new, changed since it was read, read, failed or skipped. Why it
	// failed is as a trouble of the AI has it, or answer, long or slow.
	State, Why string
	On, Open   bool
	Count      int // of what came of it
	Items      []RecordedItem
}

// RecordedItem is one thing that came of it. Kind is decided, task or open.
type RecordedItem struct {
	ID, Kind, Text, Who, Due, Quote string
}

// What the user does with them; Text is the ID of one.
const (
	RecLook   Verb = "me-rec-look"
	RecShow   Verb = "me-rec-show" // one that was found
	RecShut   Verb = "me-rec-shut"
	RecOne    Verb = "me-rec-one"
	RecAll    Verb = "me-rec-all"
	RecOpen   Verb = "me-rec-open"
	RecRead   Verb = "me-rec-read"
	RecStop   Verb = "me-rec-stop"
	RecCalm   Verb = "me-rec-calm"
	RecDrop   Verb = "me-rec-drop" // Text is the ID of an item
	RecSkip   Verb = "me-rec-skip"
	RecUnskip Verb = "me-rec-unskip"
	RecAuto   Verb = "me-rec-auto"
	RecLocal  Verb = "me-rec-local"
)
