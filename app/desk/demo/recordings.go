package demo

import (
	"slices"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

func recorded(now time.Time) *desk.Recordings {
	return &desk.Recordings{App: "wetype", Count: 4, Fresh: 2, List: []desk.Recording{
		{App: "wetype", ID: "r1", Title: "Tea shop weekly", At: now.Add(-3 * time.Hour), Exact: true, Seconds: 1860, State: "new"},
		{App: "wetype", ID: "r2", Title: "Call with the printer", At: now.Add(-26 * time.Hour), State: "new"},
		{App: "wetype", ID: "r3", Title: "Opening day", At: now.Add(-9 * 24 * time.Hour), Exact: true, Seconds: 2400, State: "read", Count: 1,
			Items: []desk.RecordedItem{{ID: "i0", Kind: "decided", Text: "Open at nine", Quote: "The shop opens at nine"}}},
		{App: "wetype", ID: "r4", Title: "Doctor", At: now.Add(-20 * 24 * time.Hour), State: "skipped"},
	}}
}

// recording is what the real service does with recordings, with made-up ones. It
// says whether a was about that.
func (d *Service) recording(x *desk.Notes, a desk.Action) bool {
	if x.Recordings == nil {
		return false
	}
	r := *x.Recordings
	r.List = slices.Clone(r.List)
	r.Trouble = nil
	n := slices.IndexFunc(r.List, func(y desk.Recording) bool { return y.ID == a.Text })
	if n < 0 && slices.Contains([]desk.Verb{desk.RecOne, desk.RecOpen, desk.RecSkip, desk.RecUnskip}, a.Do) {
		return true
	}
	switch a.Do {
	case desk.RecLook:
		r.Shown = true
	case desk.RecShow:
		r.Shown = true
		if n >= 0 {
			r.List[n].Open = true
		}
	case desk.RecShut:
		r.Shown = false
	case desk.RecOne:
		r.List[n].On = !r.List[n].On
	case desk.RecAll:
		for i := range r.List {
			r.List[i].On = r.List[i].State == "new"
		}
	case desk.RecOpen:
		r.List[n].Open = !r.List[n].Open
	case desk.RecRead:
		for i := range r.List {
			if y := &r.List[i]; y.On {
				y.On, y.Open, y.State, y.Count = false, true, "read", 2
				y.Items = []desk.RecordedItem{{ID: y.ID + "a", Kind: "decided", Text: "The menu has twelve teas", Quote: "Twelve teas on the menu"}, {ID: y.ID + "b", Kind: "task", Text: "Send the menu to the printer", Who: "Kim", Due: d.Now().AddDate(0, 0, 3).Format("2006-01-02"), Quote: "Kim sends the menu to the printer"}}
			}
		}
	case desk.RecDrop:
		for i := range r.List {
			y := &r.List[i]
			y.Items = slices.DeleteFunc(slices.Clone(y.Items), func(z desk.RecordedItem) bool { return z.ID == a.Text })
			y.Count = len(y.Items)
		}
	case desk.RecSkip:
		r.List[n] = desk.Recording{ID: r.List[n].ID, Title: r.List[n].Title, At: r.List[n].At, Exact: r.List[n].Exact, Seconds: r.List[n].Seconds, State: "skipped"}
	case desk.RecUnskip:
		r.List[n].State = "new"
	case desk.RecAuto:
		r.Auto = !r.Auto
	case desk.RecLocal:
		r.Synced = false
	case desk.RecStop, desk.RecCalm:
	default:
		return false
	}
	r.Ticked, r.Fresh = 0, 0
	for _, y := range r.List {
		if y.On {
			r.Ticked++
		}
		if y.State == "new" || y.State == "changed" {
			r.Fresh++
		}
	}
	x.Recordings = &r
	return true
}
