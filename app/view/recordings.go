package view

import (
	"math"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

const recordingsShown = 12

func (m *Model) recording(v desk.Verb, text string) func() {
	return func() { m.Do(desk.Action{Do: v, Text: text}) }
}

// recordingsRow is the way to them, below that to other AIs.
func (m *Model) recordingsRow(x *desk.Recordings) {
	if x == nil || x.Shown {
		return
	}
	t := m.T.Rec
	sub := t.Old // one that cannot say yet how many there are
	if x.Count > 0 {
		sub = dotted(t.Count(x.Count), t.AllRead)
		if x.Fresh > 0 {
			sub = dotted(t.Count(x.Count), t.Fresh(x.Fresh))
		}
	}
	title := t.Title[x.App]
	line()
	setting(title, sub, func() {
		if x.Doing != nil {
			ui.Spinner().Style(s.Width(14), s.Height(14), s.NoShrink(true))
		}
		button(t.Go, nil, plain, m.recording(desk.RecLook, "")).Label(t.Go + " " + title).Disabled(func() bool { return m.locked.Get() || x.Doing != nil })
	})
}

// recordings is the card to choose them from, with what came of each.
func (m *Model) recordings(x *desk.Recordings) {
	if x == nil || !x.Shown {
		return
	}
	t := m.T.Rec
	busy := x.Doing != nil
	off := func() bool { return busy || m.locked.Get() }
	section(t.Title[x.App], func() {
		sub := t.AskSub
		if x.Count == 0 && !busy {
			sub = t.None
		}
		if x.Waiting > 0 {
			sub += "\n" + t.Waiting(x.Waiting)
		}
		setting(t.Ask, sub, func() { button(t.Close, nil, bare, m.recording(desk.RecShut, "")).Disabled(m.locked) })
		if x.Trouble != nil && t.Troubles[x.Trouble.What] != "" {
			line()
			ui.Row().Style(row).Children(func() {
				ui.Icon(icons.CircleAlert).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
				said := t.Troubles[x.Trouble.What]
				if why := t.Whys[x.Trouble.Why]; why != "" {
					r, n := utf8.DecodeRuneInString(why)
					said += m.T.Space + string(unicode.ToUpper(r)) + why[n:]
				}
				ui.Text(said).Style(normal, s.Grow(1), s.MinWidth(0))
				button(m.T.Notes.Close, nil, bare, m.recording(desk.RecCalm, "")).Disabled(m.locked)
			})
		}
		if busy {
			line()
			ui.Row().Style(row).Children(func() {
				ui.Spinner().Style(s.Width(14), s.Height(14), s.NoShrink(true))
				said := t.Doing[x.Doing.What]
				if x.Doing.What == "read" {
					said = t.Progress(min(x.Doing.N+1, x.Doing.Of), x.Doing.Of, x.Doing.Title)
				}
				ui.Text(said).Style(normal, digits, s.Grow(1), s.MinWidth(0), oneLine)
				if x.Doing.What == "read" {
					button(t.Stop, nil, plain, m.recording(desk.RecStop, "")).Disabled(m.locked)
				}
			})
		}
		more := ui.NewSignal(false)
		for _, r := range x.List[:min(len(x.List), recordingsShown)] {
			line()
			m.recordingRow(r, off)
		}
		if rest := x.List[min(len(x.List), recordingsShown):]; len(rest) > 0 {
			for _, r := range rest { // what is at work there is not hidden
				if r.On || r.Open {
					more.Set(true)
				}
			}
			ui.DynamicOn(more.Get, func(all bool) {
				if !all {
					line()
					ui.Row().Style(row).Children(func() {
						button(t.More(x.Count-recordingsShown), icons.ChevronDown, bare, func() { more.Set(true) })
					})
					return
				}
				for _, r := range rest {
					line()
					m.recordingRow(r, off)
				}
			})
		}
		if x.Count > 0 {
			line()
			ui.Row().Style(row, s.Gap(8)).Children(func() {
				if x.Fresh > 0 {
					button(t.All, nil, plain, m.recording(desk.RecAll, "")).Disabled(off)
				}
				ui.Spacer()
				button(t.Read(x.Ticked), nil, primary, func() { m.Do(desk.Action{Do: desk.RecRead, Name: strconv.Itoa(x.Ticked)}) }).Disabled(func() bool { return off() || x.Ticked == 0 })
			})
			line()
			setting(t.Auto, t.AutoSub, func() {
				m.toggle(t.Auto, func() bool { n := m.snap.Get().Notes; return n != nil && n.Recordings != nil && n.Recordings.Auto }, func(bool) { m.Do(desk.Action{Do: desk.RecAuto}) })
			})
		}
		if x.Synced {
			line()
			setting(t.Synced, t.SyncedSub, func() { button(t.Local, nil, plain, m.recording(desk.RecLocal, "")).Disabled(off) })
		}
	})
}

// recordingRow is one of them: to tick it, and what came of it.
func (m *Model) recordingRow(r desk.Recording, off func() bool) {
	t := m.T.Rec
	ui.Row().Style(row).Children(func() {
		if r.State == "skipped" {
			ui.Box().Style(s.Width(16), s.NoShrink(true))
		} else {
			ui.Checkbox(ui.NewSignal(r.On), "").Label(r.Title).Disabled(off).OnChange(m.recording(desk.RecOne, r.ID))
		}
		when := r.At.Local().Format("2006-01-02 15:04")
		if !r.Exact {
			when = t.Made(when)
		}
		about := []string{when}
		if r.Seconds > 0 {
			about = append(about, t.Minutes(max(1, int(math.Round(r.Seconds/60)))))
		}
		switch {
		case r.State == "failed" && t.Whys[r.Why] != "":
			about = append(about, t.Whys[r.Why])
		case r.Count > 0:
			about = append(about, t.Found(r.Count))
		case r.State == "read":
			about = append(about, t.Nothing)
		}
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(r.Title).Style(strong, oneLine)
			ui.Text(dotted(about...)).Style(small, digits)
		})
		if said := t.States[r.State]; said != "" {
			pill(said, map[string]tone{"changed": toneAccent, "read": toneGood, "failed": toneWait, "skipped": toneQuiet}[r.State])
		}
		if r.Count > 0 {
			label := t.Show
			if r.Open {
				label = t.Hide
			}
			button(label, nil, plain, m.recording(desk.RecOpen, r.ID)).Label(label + " " + r.Title).Disabled(m.locked)
		}
		if r.State == "skipped" {
			button(t.Unskip, nil, bare, m.recording(desk.RecUnskip, r.ID)).Label(t.Unskip + " " + r.Title).Disabled(off)
		} else {
			button(t.Skip, nil, bare, func() { m.Do(desk.Action{Do: desk.RecSkip, Text: r.ID, Name: r.Title}) }).Label(t.Skip + " " + r.Title).Disabled(off)
		}
	})
	if !r.Open || len(r.Items) == 0 {
		return
	}
	ui.Column().Style(s.Padding(0, 16, 12, 44), s.Gap(10)).Children(func() {
		for _, y := range r.Items {
			ui.Row().Style(s.Gap(10), s.Align(s.Start)).Children(func() {
				pill(t.Kinds[y.Kind], map[string]tone{"decided": toneGood, "task": toneAccent, "open": toneWait}[y.Kind])
				ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
					by := ""
					if len(y.Due) == len("2006-01-02") {
						by = t.By(strings.TrimPrefix(y.Due, strconv.Itoa(r.At.Local().Year())+"-"))
					}
					ui.Text(dotted(y.Text, y.Who, by)).Style(normal).Selectable()
					if y.Quote != "" {
						ui.Text("“" + y.Quote + "”").Style(small).Selectable()
					}
				})
				button(t.Drop, nil, bare, m.recording(desk.RecDrop, y.ID)).Label(t.Drop + " " + y.Text).Disabled(m.locked)
			})
		}
		ui.Text(m.originOf(desk.Whence{Kind: "recording", App: r.App, At: desk.Moment{Time: r.At}, Exact: &r.Exact, Place: r.Place, Made: "ai", Ref: r.ID})).Style(small).Selectable()
	})
}
