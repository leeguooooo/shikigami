// Package book has the calendar of this Mac follow the plans that on-call keeps.
// The app does it, as its signature stays the same and with it the user's yes.
package book

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/internal/planner"
)

// Service is the part of the on-call service it needs.
type Service interface {
	Load(context.Context) (desk.Snapshot, error)
	Do(context.Context, desk.Action) (*desk.Question, error)
	Shelves(context.Context, []desk.Shelf) (desk.Wanted, error)
	Shelved(ctx context.Context, id string, items []desk.ShelfItem) error
}

// Every so often what others share is read again. The service keeps it for ten
// minutes.
const readEvery = 4 * time.Minute

// Book writes one plan after the other.
type Book struct {
	Service Service
	Planner planner.Planner
	// Names are the calendar's name and how a day is written, in the app's
	// language. They are asked for at every write.
	Names func() (list string, day func(time.Time) string)
	// Changed hears whether the user lets the app write.
	Changed func(planner.Access)

	mu     sync.Mutex
	access planner.Access

	reading sync.Mutex
	read    time.Time
}

// Run follows until ctx ends: at every word on news, and once a minute, as the
// permission is given and taken in the system's settings.
func (b *Book) Run(ctx context.Context, news <-chan struct{}) {
	tick := time.NewTicker(time.Minute)
	defer tick.Stop()
	for {
		b.look()
		b.write(ctx)
		b.Share(ctx, false)
		select {
		case <-ctx.Done():
			return
		case <-news:
		case <-tick.C:
		}
	}
}

func (b *Book) look() planner.Access {
	a, err := b.Planner.Access()
	if err != nil {
		log.Println("calendar:", err)
		a = planner.Denied
	}
	b.set(a)
	return a
}

func (b *Book) set(a planner.Access) {
	b.mu.Lock()
	same := b.access == a
	b.access = a
	b.mu.Unlock()
	if !same && b.Changed != nil {
		b.Changed(a)
	}
}

// Share tells the service when those are busy who share a calendar with the user
// on this Mac. Unless it is now, not more often than needed.
func (b *Book) Share(ctx context.Context, now bool) {
	b.reading.Lock()
	defer b.reading.Unlock()
	if !now && time.Since(b.read) < readEvery {
		return
	}
	b.read = time.Now()
	if err := b.share(ctx); err != nil && !errors.Is(err, planner.ErrDenied) && ctx.Err() == nil {
		log.Println("calendar: shared:", err)
	}
}

func (b *Book) share(ctx context.Context) error {
	all, err := b.Planner.Shelves(ctx)
	if err != nil {
		return err
	}
	list := make([]desk.Shelf, len(all))
	for i, x := range all {
		list[i] = desk.Shelf(x)
	}
	want, err := b.Service.Shelves(ctx, list)
	if err != nil {
		return err
	}
	for _, id := range want.Ask {
		got, err := b.Planner.Items(ctx, id, want.From, want.To)
		if err != nil {
			return err
		}
		items := make([]desk.ShelfItem, len(got))
		for i, x := range got {
			items[i] = desk.ShelfItem(x)
		}
		if err := b.Service.Shelved(ctx, id, items); err != nil {
			return err
		}
	}
	return nil
}

// Ask has macOS ask the user. It returns once they answered.
func (b *Book) Ask(ctx context.Context) {
	a, err := b.Planner.Ask(ctx)
	if err != nil {
		log.Println("calendar:", err)
		return
	}
	b.set(a)
}

func (b *Book) write(ctx context.Context) {
	s, err := b.Service.Load(ctx)
	if err != nil || s.Dates == nil || s.ReadOnly || len(s.Dates.Write)+len(s.Dates.Move) == 0 || b.look() != planner.Granted {
		return
	}
	for _, e := range s.Dates.Write {
		if !b.say(ctx, e.ID, func() (string, error) { return b.one(ctx, e) }) {
			return
		}
	}
	for _, e := range s.Dates.Move {
		if !b.say(ctx, e.ID, func() (string, error) { return b.move(ctx, e) }) {
			return
		}
	}
}

// say does something and tells the service what came of it. False: not now.
func (b *Book) say(ctx context.Context, id string, do func() (string, error)) bool {
	if ctx.Err() != nil {
		return false
	}
	got, err := do()
	if err != nil {
		// The next look tries again. The plan stands as not written yet.
		log.Println("calendar:", err)
		return true
	}
	if _, err := b.Service.Do(ctx, desk.Action{Do: desk.DateWrote, ID: id, Text: got}); err != nil {
		log.Println("calendar:", err)
		return false
	}
	return true
}

// move does one step of moving an entry to the calendar of the chat app, and
// returns what to say of it.
func (b *Book) move(ctx context.Context, e desk.Step) (string, error) {
	var said string
	var err error
	switch e.Step {
	case "check":
		said, err = "still", b.Planner.Still(ctx, b.entry(e.Entry))
	case "take":
		said, err = "moved", b.Planner.Take(ctx, b.entry(e.Entry))
	default:
		return "", errors.New("unknown step " + e.Step)
	}
	if errors.Is(err, planner.ErrHands) {
		said, err = "touched", nil
	}
	return `{"got":"` + said + `"}`, err
}

// entry is a plan as it is written on this Mac.
func (b *Book) entry(e desk.Entry) planner.Entry {
	list, day := b.Names()
	x := planner.Entry{List: list, Title: e.Title, Note: note(e.Plan, day), Start: e.At, Day: e.Day}
	if e.Was != nil {
		x.Old = &planner.Written{Ref: e.Ref, Title: e.Was.Title, Start: e.Was.At, Day: e.Was.Day}
	}
	return x
}

// one writes an entry and returns what to say of it.
func (b *Book) one(ctx context.Context, e desk.Entry) (string, error) {
	x := b.entry(e)
	said := map[string]any{"title": e.Title, "day": e.Day, "off": e.Off}
	if !e.At.IsZero() {
		said["at"] = e.At
	}
	var err error
	if e.Off {
		if err = b.Planner.Remove(ctx, x); err == nil {
			said["got"] = "removed"
		}
	} else {
		var ref string
		if ref, err = b.Planner.Put(ctx, x); err == nil {
			said["ref"] = ref
		}
	}
	if errors.Is(err, planner.ErrHands) {
		said["got"], err = "hands", nil
	}
	if err != nil {
		return "", err
	}
	out, err := json.Marshal(said)
	return string(out), err
}

// note says where it comes from. What was written stays on this Mac: a calendar
// goes to other devices, and may be shared.
func note(p desk.Plan, day func(time.Time) string) string {
	parts := []string{p.Who}
	if p.Where != p.Who {
		parts = append(parts, p.Where)
	}
	if !p.Said.IsZero() {
		parts = append(parts, day(p.Said.Local()))
	}
	return strings.Trim(strings.Join(parts, " · "), " ·")
}
