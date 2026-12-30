// Package planner writes the plans that on-call keeps into the user's own
// Calendar and Reminders, each into a list of its own. It is a native module:
// swift/ implements it with EventKit.
package planner

import (
	"context"
	"time"

	"github.com/egoist/mygo/native"
)

// Planner is Calendar and Reminders on this Mac. It changes nothing but what
// it wrote itself.
//
//mygo:native
type Planner interface {
	// Access says whether the user lets the app write, without asking them.
	Access() (Access, error)
	// Ask has macOS ask the user, for Calendar and then for Reminders.
	Ask(ctx context.Context) (Access, error)
	// Put adds an entry, or changes the one that Old describes, and returns the
	// name to find it by. ErrHands: the user changed or removed that one.
	Put(ctx context.Context, e Entry) (string, error)
	// Remove takes an entry out again. One that is gone already is no error.
	Remove(ctx context.Context, e Entry) error
	// Still looks at the meeting that Old describes before it moves to another
	// calendar. ErrHands: it is gone, or anything about it is not as it was
	// written, its length, note and alerts included.
	Still(ctx context.Context, e Entry) error
	// Take takes it out once it has moved, if it is still so. One that is gone
	// is no error: an earlier Take was cut off before it could say so.
	Take(ctx context.Context, e Entry) error
	// Shelves are the calendars that may be somebody else's. macOS does not say
	// whose they are. Like Items it changes nothing.
	Shelves(ctx context.Context) ([]Shelf, error)
	// Items is what stands in one of them.
	Items(ctx context.Context, shelf string, from, to time.Time) ([]Item, error)
}

// Shelf is a calendar. From is the account it is in.
type Shelf struct{ ID, Title, From string }

// Item is an entry of a calendar. Free: it takes no time. A whole one ends at
// the midnight after its last day.
type Item struct {
	From, To    time.Time
	Whole, Free bool
	Title       string
}

type Access string

const (
	Granted Access = "granted"
	Unasked Access = "unasked"
	Denied  Access = "denied"
)

// Entry is a meeting, with Start, or a thing due on a day, with Day as
// 2006-01-02.
type Entry struct {
	// List is the calendar and the list of reminders it goes into.
	List  string
	Title string
	Note  string
	Start time.Time
	Day   string
	// Old is how it was written the last time; nil if it never was.
	Old *Written
}

// Written is an entry as it stands in the calendar, unless the user changed it.
type Written struct {
	Ref   string
	Title string
	Start time.Time
	Day   string
}

var (
	ErrHands  = native.NewError("hands")
	ErrDenied = native.NewError("denied")
)
