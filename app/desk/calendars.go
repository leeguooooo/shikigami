package desk

import "time"

// Calendar is somebody's day, as far as they let the user see it.
type Calendar struct {
	// ID is that of the Known, "me" for the user.
	ID, Name string
	// State is leave, busy, clear, blank for an empty calendar, or unseen. Line
	// says it in words, for the user only.
	State, Line string
	Slots       []Slot
	// Shelf is the calendar on this Mac that is theirs.
	Shelf string
}

// Shelf is a calendar on this Mac that may be somebody else's. From is the
// account it is in.
type Shelf struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	From  string `json:"from"`
}

// ShelfItem is what stands in one. Title goes no further than the memory of
// the service.
type ShelfItem struct {
	From  time.Time `json:"from"`
	To    time.Time `json:"to"`
	Whole bool      `json:"whole"`
	Free  bool      `json:"free"`
	Title string    `json:"title"`
}

// Wanted are the calendars that are somebody's, and the time to read.
type Wanted struct {
	Ask      []string
	From, To time.Time
}

// Slot is a time that is taken today. Title is empty where they do not show it.
type Slot struct {
	From, To time.Time
	Whole    bool
	Title    string
}

// Calendars are days beside each other.
type Calendars struct {
	People []Calendar
	// Shelves are there to choose from. Linked are the accounts of those who
	// have one.
	Shelves []Shelf
	Linked  []string
}

// MostCalendars is how many colleagues can be beside each other.
const MostCalendars = 5
