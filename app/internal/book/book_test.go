package book

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/internal/planner"
)

type service struct {
	want  []string
	kept  map[string][]desk.ShelfItem
	heard []desk.Shelf
	s     desk.Snapshot
	said  []map[string]any
}

func (x *service) Load(context.Context) (desk.Snapshot, error) { return x.s, nil }
func (x *service) Do(_ context.Context, a desk.Action) (*desk.Question, error) {
	var m map[string]any
	if err := json.Unmarshal([]byte(a.Text), &m); err != nil || a.Do != desk.DateWrote {
		return nil, errors.New("not said well")
	}
	m["id"] = a.ID
	x.said = append(x.said, m)
	return nil, nil
}

type fake struct {
	shelves       []planner.Shelf
	items         []planner.Item
	asked         []string
	access        planner.Access
	put, removed  []planner.Entry
	looked, taken []planner.Entry
	err           error
}

func (f *fake) Access() (planner.Access, error) { return f.access, nil }
func (f *fake) Ask(context.Context) (planner.Access, error) {
	f.access = planner.Granted
	return f.access, nil
}
func (f *fake) Put(_ context.Context, e planner.Entry) (string, error) {
	f.put = append(f.put, e)
	return "ref-" + e.Title, f.err
}
func (f *fake) Remove(_ context.Context, e planner.Entry) error {
	f.removed = append(f.removed, e)
	return f.err
}

func (f *fake) Still(_ context.Context, e planner.Entry) error {
	f.looked = append(f.looked, e)
	return f.err
}
func (f *fake) Take(_ context.Context, e planner.Entry) error {
	f.taken = append(f.taken, e)
	return f.err
}

// The steps of a move are done one by one, and what the user changed is said to be theirs.
func TestMove(t *testing.T) {
	const steps = `[{"id":"a","title":"Review","who":"Lin","at":"2027-01-07T15:00:00.000Z","ref":"R1","was":{"title":"Review","at":"2027-01-07T15:00:00.000Z"},"step":"check"},
		{"id":"b","title":"Visit","who":"Venue","at":"2027-01-09T15:00:00.000Z","ref":"R2","was":{"title":"Visit","at":"2027-01-09T14:00:00.000Z"},"step":"take"},{"id":"c","step":"later"}]`
	for _, x := range []struct {
		err  error
		want []any
	}{{nil, []any{"still", "moved"}}, {planner.ErrHands, []any{"touched", "touched"}}, {errors.New("no"), nil}} {
		b, s, f := book("[]")
		if err := json.Unmarshal([]byte(steps), &s.s.Dates.Move); err != nil {
			t.Fatal(err)
		}
		f.err = x.err
		b.write(t.Context())
		if len(f.looked) != 1 || len(f.taken) != 1 || len(f.put)+len(f.removed) != 0 || f.looked[0].Old.Ref != "R1" || f.taken[0].Old.Start.Hour() != 14 {
			t.Fatalf("%+v", f)
		}
		if len(s.said) != len(x.want) {
			t.Fatalf("%+v", s.said)
		}
		for i, w := range x.want {
			if s.said[i]["got"] != w {
				t.Errorf("%+v", s.said)
			}
		}
	}
}

var at = time.Date(2027, 1, 7, 15, 0, 0, 0, time.UTC)

func book(entries string) (*Book, *service, *fake) {
	x, f := &service{s: desk.Snapshot{Dates: &desk.Dates{}}}, &fake{access: planner.Granted}
	if err := json.Unmarshal([]byte(entries), &x.s.Dates.Write); err != nil {
		panic(err)
	}
	return &Book{Service: x, Planner: f, Names: func() (string, func(time.Time) string) {
		return "Shikigami", func(t time.Time) string { return t.Format("Jan 2") }
	}}, x, f
}

// As the service says them.
const three = `[
	{"id":"a","title":"Review","who":"Lin","where":"Design","quote":"Thursday at 3pm, bring the numbers","said":"2026-12-28T04:00:00Z","at":"2027-01-07T15:00:00.000Z","off":false,"ref":""},
	{"id":"b","title":"Summary","who":"Nora","where":"Nora","day":"2027-01-08","off":false,"ref":"R1","was":{"title":"Summary","day":"2027-01-06"}},
	{"id":"c","title":"Visit","who":"Venue","at":"2027-01-09T15:00:00.000Z","off":true,"ref":"R2","was":{"title":"Visit","at":"2027-01-09T14:00:00.000Z"}}]`

func TestWrites(t *testing.T) {
	b, x, f := book(three)
	b.write(t.Context())
	if len(f.put) != 2 || len(f.removed) != 1 || len(x.said) != 3 {
		t.Fatalf("%+v %+v %+v", f.put, f.removed, x.said)
	}
	if e := f.put[0]; e.Old != nil || !e.Start.Equal(at) || e.Note != "Lin · Design · Dec 28" || strings.Contains(e.Note, "numbers") {
		t.Errorf("%+v", e)
	}
	if e := f.put[1]; e.Old == nil || e.Old.Ref != "R1" || e.Old.Day != "2027-01-06" || e.Day != "2027-01-08" || e.Note != "Nora" {
		t.Errorf("%+v", e)
	}
	if e := f.removed[0]; e.Old == nil || e.Old.Start.Hour() != 14 {
		t.Errorf("%+v", e)
	}
	if x.said[0]["ref"] != "ref-Review" || x.said[0]["at"] != "2027-01-07T15:00:00Z" || x.said[2]["got"] != "removed" {
		t.Errorf("%+v", x.said)
	}
}

// Nothing is written, and nothing said, without a yes. The yes is only asked for by Ask.
func TestNoAccess(t *testing.T) {
	b, x, f := book(three)
	var heard []planner.Access
	b.Changed = func(a planner.Access) { heard = append(heard, a) }
	f.access = planner.Unasked
	b.look()
	b.write(t.Context())
	if len(f.put)+len(f.removed)+len(x.said) != 0 {
		t.Fatal("written without a yes")
	}
	b.Ask(t.Context())
	b.write(t.Context())
	if len(x.said) != 3 || len(heard) != 2 || heard[1] != planner.Granted {
		t.Fatalf("%v %v", x.said, heard)
	}
}

func TestHandsAndTrouble(t *testing.T) {
	b, x, f := book(three)
	f.err = planner.ErrHands
	b.write(t.Context())
	if len(x.said) != 3 || x.said[0]["got"] != "hands" || x.said[0]["ref"] != nil {
		t.Fatalf("%+v", x.said)
	}
	b, x, f = book(three)
	f.err = errors.New("no")
	b.write(t.Context())
	if len(x.said) != 0 {
		t.Fatalf("a failure is not said to be written: %+v", x.said)
	}
}

func (x *service) Shelves(_ context.Context, list []desk.Shelf) (desk.Wanted, error) {
	x.heard = list
	return desk.Wanted{Ask: x.want, From: at, To: at.AddDate(0, 0, 31)}, nil
}
func (x *service) Shelved(_ context.Context, id string, items []desk.ShelfItem) error {
	if x.kept == nil {
		x.kept = map[string][]desk.ShelfItem{}
	}
	x.kept[id] = items
	return nil
}
func (f *fake) Shelves(context.Context) ([]planner.Shelf, error) { return f.shelves, f.err }
func (f *fake) Items(_ context.Context, id string, _, _ time.Time) ([]planner.Item, error) {
	f.asked = append(f.asked, id)
	return f.items, f.err
}

// Only the calendars that are somebody's are read, and not at every word.
func TestShare(t *testing.T) {
	b, x, f := book("[]")
	f.shelves = []planner.Shelf{{ID: "a", Title: "nora@example.com", From: "Google"}, {ID: "b", Title: "Home", From: "iCloud"}}
	f.items = []planner.Item{{From: at, To: at.Add(time.Hour), Title: "Review"}}
	x.want = []string{"a"}
	b.Share(t.Context(), false)
	b.Share(t.Context(), false)
	if len(x.heard) != 2 || x.heard[0].Title != "nora@example.com" || len(f.asked) != 1 || len(x.kept) != 1 || !x.kept["a"][0].To.Equal(at.Add(time.Hour)) {
		t.Fatalf("%+v %+v", x, f)
	}
	b.Share(t.Context(), true)
	if len(f.asked) != 2 {
		t.Error("not read again for a new one")
	}
	// Without a yes nothing is told.
	f.err, x.heard = planner.ErrDenied, nil
	b.Share(t.Context(), true)
	if x.heard != nil || len(f.asked) != 2 {
		t.Error("told without a yes")
	}
}
