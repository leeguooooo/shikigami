package demo

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// things are the matters of the made-up reports: the same ones, as the page of
// memory has them.
func (d *Service) things() []desk.Thing {
	if d.scene == Empty || d.scene == Fresh || d.scene == NoLark {
		return nil
	}
	r, c, now := reports[d.lang], cast[d.lang], d.Now()
	at := func(days, hour int) time.Time {
		return time.Date(now.Year(), now.Month(), now.Day()-days, hour, 20, 0, 0, now.Location())
	}
	who := func(id, name, why string) desk.Tie {
		return desk.Tie{Kind: "person", Ref: id, ID: id, App: "lark", Name: c[name], At: at(1, 11), Why: why}
	}
	of := func(id string, m int, state, waits string, days int, links ...desk.Tie) desk.Thing {
		t := desk.Thing{ID: id, Title: r.matters[m][0], Outcome: r.matters[m][2], State: state, Waits: waits, Circle: desk.Work, From: at(days, 10), To: at(days, 15), Links: links}
		t.Steps = []desk.Turn{{At: t.To, Text: t.Outcome, Where: c["c2"], App: "lark"}}
		for _, l := range links {
			if l.Kind == "person" {
				t.People = append(t.People, desk.Someone{ID: l.ID, Name: l.Name})
			}
		}
		return t
	}
	session := func(id string) desk.Tie {
		return desk.Tie{Kind: "session", Ref: "claude-" + id, ID: id, Name: c[id], At: at(1, 15), Why: "worked"}
	}
	chat := func(id string) desk.Tie {
		return desk.Tie{Kind: "chat", Ref: "lark:" + id, ID: "lark:" + id, App: "lark", Name: c[id], At: at(1, 11), Why: "asked"}
	}
	list := []desk.Thing{
		of("t1", 0, "waits", c["c10"], 1, who("p1", "c1", "with"), who("p2", "c4", "named"), chat("c2"), session("s1"),
			desk.Tie{Kind: "date", Ref: "d1", ID: "d1", App: "lark", Name: said[d.lang][1][0], At: at(1, 11), Why: "agreed"},
			desk.Tie{Kind: "note", Ref: "work/ledger.md", ID: "work/ledger.md", Name: "ledger", At: at(1, 16), Why: "cited"}),
		of("t2", 6, "waits", "me", 1, who("p4", "c9", "with"), session("s4")),
		of("t3", 1, "done", "", 1, who("p1", "c1", "with"), session("s3")),
		of("t4", 4, "done", "", 2, who("p2", "c4", "with"), chat("c3"), session("s2")),
		of("t5", 7, "done", "", 3, session("s8")),
		of("t6", 2, "waits", c["c4"], 12, who("p2", "c4", "with")),
	}
	list[5].Quiet = true
	list[0].From = at(3, 10)
	if !d.over["split:t1"] {
		list[0].Steps[0].ID, list[0].Steps[0].Apart = "t1b", true
	}
	list[0].Steps = append([]desk.Turn{{At: at(3, 10), Text: r.matters[6][1], Where: c["c2"], App: "lark"}}, list[0].Steps...)
	var out []desk.Thing
	for _, t := range list {
		t.Origins = d.origins(t)
		if d.over["gone:"+t.ID] {
			continue
		}
		if n := d.called[t.ID]; n != "" {
			t.Title = n
			t.Origins = slices.Insert(t.Origins, 0, desk.Whence{Kind: "user", Name: n, Made: "user"})
		}
		t.Links = slices.DeleteFunc(t.Links, func(l desk.Tie) bool { return d.over["cut:"+t.ID+l.Kind+l.Ref] })
		out = append(out, t)
	}
	return out
}

// origins are the chats and sessions that a matter was put together from.
func (d *Service) origins(t desk.Thing) (out []desk.Whence) {
	for _, l := range t.Links {
		if l.Kind == "chat" || l.Kind == "session" {
			out = append(out, d.origin(l))
		}
	}
	if len(out) == 0 {
		return reported(t)
	}
	return out
}

func (d *Service) origin(l desk.Tie) desk.Whence {
	o := desk.Whence{Kind: l.Kind, App: l.App, Name: l.Name, At: desk.Moment{Time: l.At}, Made: "ai", Ref: l.Ref}
	switch l.Kind {
	case "session":
		o.App, o.ID = "claude", l.ID
	case "date":
		o.Kind, o.Name, o.Who, o.Ref = "chat", cast[d.lang]["c2"], cast[d.lang]["c1"], "lark:c2"
	case "note":
		o.Name, o.Made = l.Ref, ""
	}
	return o
}

func reported(t desk.Thing) []desk.Whence {
	return []desk.Whence{{Kind: "report", At: desk.Moment{Time: t.To}, Made: "ai", Ref: t.To.Format(time.DateOnly)}}
}

func (d *Service) recall(ctx context.Context) ([]desk.Thing, error) {
	if err := d.wait(ctx); err != nil {
		return nil, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.scene == Failed {
		return nil, ErrDown
	}
	return d.things(), nil
}

func (d *Service) Things(ctx context.Context, who string) (desk.Things, error) {
	all, err := d.recall(ctx)
	if who != "" {
		all = slices.DeleteFunc(all, func(t desk.Thing) bool {
			return !slices.ContainsFunc(t.People, func(p desk.Someone) bool { return p.ID == who })
		})
	}
	x := desk.Things{Matters: all, Total: len(all)}
	d.mu.Lock()
	defer d.mu.Unlock()
	at := func(id string) int { return slices.IndexFunc(all, func(t desk.Thing) bool { return t.ID == id }) }
	if i, j := at("t1"), at("t2"); who == "" && i >= 0 && j >= 0 && !d.over["asked"] {
		x.Pair = &desk.Pair{ID: "t1:t2"}
		x.Pair.A.ID, x.Pair.A.Title, x.Pair.A.Outcome, x.Pair.A.To = "t1", all[i].Title, all[i].Outcome, all[i].To
		x.Pair.B.ID, x.Pair.B.Title, x.Pair.B.Outcome, x.Pair.B.To = "t2", all[j].Title, all[j].Outcome, all[j].To
	}
	return x, err
}

func (d *Service) Thing(ctx context.Context, id string) (desk.Thing, error) {
	all, err := d.recall(ctx)
	if err != nil {
		return desk.Thing{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if i := slices.IndexFunc(all, func(t desk.Thing) bool { return t.ID == id }); i >= 0 {
		all[i].Words = d.tied(all[i])
		return all[i], nil
	}
	return desk.Thing{}, errGone
}

func (d *Service) Look(ctx context.Context, query string) (desk.Hits, error) {
	all, err := d.recall(ctx)
	var out desk.Hits
	q := strings.ToLower(strings.TrimSpace(query))
	d.mu.Lock()
	defer d.mu.Unlock()
	for _, t := range all {
		for _, l := range d.tied(t) {
			if q != "" && strings.Contains(strings.ToLower(l.Name), q) && !slices.ContainsFunc(out.Hits, func(h desk.Hit) bool { return h.Ref == l.Ref }) {
				out.Hits = append(out.Hits, desk.Hit{Kind: l.Kind, Ref: l.Ref, Title: l.Name, At: desk.Moment{Time: t.To}, Origins: reported(t)})
			}
		}
		if strings.Contains(strings.ToLower(t.Title+" "+t.Outcome), q) {
			out.Hits = append(out.Hits, desk.Hit{Kind: "matter", Ref: t.ID, Title: t.Title, Line: t.Outcome, At: desk.Moment{Time: t.To}, Origins: t.Origins})
		}
		for _, p := range t.People {
			if strings.Contains(strings.ToLower(p.Name), q) && !slices.ContainsFunc(out.Hits, func(h desk.Hit) bool { return h.Ref == p.ID }) {
				out.Hits = append(out.Hits, desk.Hit{Kind: "person", Ref: p.ID, Title: p.Name, Origins: t.Origins})
			}
		}
	}
	return out, err
}

func (d *Service) Answer(ctx context.Context, query string) (desk.Said, error) {
	got, err := d.Look(ctx, query)
	for _, h := range got.Hits {
		if h.Kind == "matter" {
			return desk.Said{Text: h.Line, From: []desk.Hit{h}}, err
		}
	}
	return desk.Said{}, err
}

func (d *Service) PhoneMatters(ctx context.Context, who, query string, from int) (desk.Things, error) {
	x, err := d.Things(ctx, who)
	if err != nil {
		return desk.Things{}, err
	}
	var rows []desk.Thing
	for _, v := range x.Matters {
		if strings.Contains(strings.ToLower(v.Title+" "+v.Outcome), strings.ToLower(query)) {
			rows = append(rows, desk.Thing{Title: v.Title, Outcome: v.Outcome, State: v.State, To: v.To})
		}
	}
	from = min(max(0, from), len(rows))
	return desk.Things{Matters: rows[from:min(len(rows), from+30)], Total: len(rows)}, nil
}

// Library uses the same fictional reports as the desktop. Only the links
// that the phone can follow appear on a matter.
func (d *Service) Library(ctx context.Context, by, key, kind, query string, from int) (x desk.LibraryPage, err error) {
	switch by {
	case "list":
		var list desk.Things
		list, err = d.Things(ctx, key)
		q := strings.ToLower(strings.TrimSpace(query))
		if q == "" && from == 0 && kind == "" {
			x.Things.Pair = list.Pair
		}
		for _, v := range list.Matters {
			if !strings.Contains(strings.ToLower(v.Title+" "+v.Outcome), q) {
				continue
			}
			month := v.To.Local().Format("2006-01")
			if !slices.Contains(x.Things.Months, month) {
				x.Things.Months = append(x.Things.Months, month)
			}
			if kind != "" && kind != month {
				continue
			}
			if x.Things.Total >= from && len(x.Things.Matters) < 30 {
				v.Links = nil
				v.Origins = nil
				v.Steps = nil
				x.Things.Matters = append(x.Things.Matters, v)
			}
			x.Things.Total++
		}
	case "detail":
		x.Thing, err = d.Thing(ctx, key)
		x.Thing.Links = slices.DeleteFunc(x.Thing.Links, func(l desk.Tie) bool { return l.Kind != "person" })
		x.Thing.Origins = nil
		for i, s := range x.Thing.Steps {
			x.Thing.Steps[i] = desk.Turn{At: s.At, Text: s.Text}
		}
	case "map":
		x.Around, err = d.around(ctx, kind, key, true)
	case "look":
		x.Hits, err = d.Look(ctx, query)
	case "answer":
		x.Said, err = d.Answer(ctx, query)
	default:
		err = errGone
	}
	return x, err
}

func (d *Service) HistoryThings(ctx context.Context, who string, span desk.MemoryRange) (desk.HistoryPage, error) {
	x, err := d.Things(ctx, who)
	if err != nil {
		return desk.HistoryPage{}, err
	}
	if span.Start != "" {
		x.Pair = nil
		x.Matters = slices.DeleteFunc(x.Matters, func(t desk.Thing) bool {
			day := t.To.Local().Format(time.DateOnly)
			return day < span.Start || day > span.End
		})
	}
	x.Total = len(x.Matters)
	const size = 40
	pages := (x.Total + size - 1) / size
	span.Page = max(0, min(span.Page, pages-1))
	start := span.Page * size
	x.Matters = x.Matters[start:min(start+size, x.Total)]
	return desk.HistoryPage{Things: x, History: &desk.MemoryHistory{MemoryRange: span, Pages: pages}}, nil
}
