package view

import (
	"context"
	"fmt"
	"slices"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// The hours that a day is drawn with.
const dawn, dusk = 8, 20

// readBeside gets the days beside each other. With keep they are those of ids
// from now on.
func (m *Model) readBeside(ids []string, keep bool) {
	go func() {
		got, err := m.svc.Calendars(context.Background(), ids, keep)
		m.post(func() {
			switch {
			case err == nil:
				m.linked = got.Linked
				m.beside.Set(got.People)
			case keep: // an older service does not know it, and then nothing is offered
				m.fail(err)
			}
		})
	}()
}

// besides are today's calendars of the user and the colleagues they work with
// most, or have chosen.
func (m *Model) besides() {
	t := m.T.Calendars
	m.readBeside(nil, false)
	// What is taken changes during the day.
	ui.Watch(func() int64 { return m.now.Get().Unix() / 600 }, func(int64, int64) { m.readBeside(nil, false) })
	others := func(all []desk.Calendar) (ids []string) {
		for _, x := range all {
			if x.ID != "me" {
				ids = append(ids, x.ID)
			}
		}
		return ids
	}
	ui.Show(func() bool { return len(m.beside.Get()) > 0 }, func() {
		section(t.Title, func() {
			ui.Row().Style(row).Children(func() { ui.Text(t.Sub).Style(small) })
			// One scale for all of them, over the strips.
			ui.Row().Style(row, s.Padding(0, 16, 6, 16), s.MinHeight(0)).Children(func() {
				ui.Box().Style(s.Width(32), s.NoShrink(true))
				ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(hours)
				ui.Box().Style(s.Width(28), s.NoShrink(true))
			})
			line()
			rows(m.beside.Get, func(x desk.Calendar) {
				m.oneDay(x, func() {
					m.readBeside(slices.DeleteFunc(others(m.beside.Peek()), func(id string) bool { return id == x.ID }), true)
				})
			})
			ui.Show(func() bool { return len(others(m.beside.Get())) == 0 }, func() {
				line()
				ui.Row().Style(row).Children(func() { ui.Text(t.Nobody).Style(small) })
			})
			ui.Show(func() bool { return len(others(m.beside.Get())) < desk.MostCalendars }, func() {
				line()
				ui.Row().Style(row).Children(func() {
					who := ui.NewSignal("")
					all := m.folk(func(c desk.Contact) bool {
						return c.App == desk.Lark || c.App == desk.DingTalk || slices.Contains(m.linked, keyOf(c))
					})
					ui.Combobox(who, all.names).Placeholder(t.Add).Label(t.Add).Style(s.Width(240)).Disabled(m.locked)
					ui.Watch(who.Get, func(name, _ string) {
						if key := all.keys[name]; key != "" {
							who.Set("")
							m.readBeside(append(others(m.beside.Peek()), key), true)
						}
					})
				})
			})
		})
	})
}

// oneDay is a row: who, what it comes to, and the day as a strip.
func (m *Model) oneDay(x desk.Calendar, drop func()) {
	t, name := m.T.Calendars, x.Name
	if x.ID == "me" {
		name = m.T.Net.Me
	}
	ui.Row().Style(row).Children(func() {
		m.portrait(x.ID, name, false, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(4)).Children(func() {
			ui.Row().Style(s.Gap(10), s.Align(s.Center)).Children(func() {
				ui.Text(name).Style(strong, oneLine, s.NoShrink(true))
				if x.ID != "me" { // it speaks of somebody else
					ui.Text(x.Line).Style(small, s.Grow(1), s.MinWidth(0))
				}
			})
			if x.State != "blank" && x.State != "unseen" {
				m.strip(x)
			}
		})
		if x.ID == "me" {
			ui.Box().Style(s.Width(28), s.NoShrink(true))
		} else {
			iconButton(icons.X, t.Drop+" "+name, drop).Disabled(m.locked)
		}
	})
}

// slotText is a time with what they show of it.
func (m *Model) slotText(x desk.Slot) string {
	t := m.T.Calendars
	what := x.Title
	if what == "" {
		what = t.Taken
	}
	if x.Whole {
		return dotted(t.Whole, what)
	}
	return x.From.Local().Format("15:04") + "–" + x.To.Local().Format("15:04") + "  " + what
}

// strip is the working day of somebody, dark where it is taken.
func (m *Model) strip(x desk.Calendar) {
	first := midnight(ui.Untrack(m.now.Get), 0)
	minute := func(at time.Time) int { return min(max(int(at.Sub(first).Minutes()), dawn*60), dusk*60) }
	ui.Row().Label(x.Line).Style(s.Height(10), s.Radius(3), s.Overflow(s.Clip), s.Background(quiet), s.NoShrink(true)).Children(func() {
		at := dawn * 60
		piece := func(to int, fn func(ui.Element)) {
			if to > at {
				fn(ui.Box().Style(s.Grow(float32(to-at)), s.Basis(0), s.Height(10)))
				at = to
			}
		}
		// Those of a whole day come after the others, for what they leave.
		for _, y := range x.Slots {
			if y.Whole {
				continue
			}
			piece(minute(y.From), func(ui.Element) {})
			piece(minute(y.To), func(b ui.Element) { b.Tooltip(m.slotText(y)).Style(s.Background(accent)) })
		}
		whole := slices.IndexFunc(x.Slots, func(y desk.Slot) bool { return y.Whole })
		piece(dusk*60, func(b ui.Element) {
			if whole >= 0 {
				b.Tooltip(m.slotText(x.Slots[whole])).Style(s.Background(heat[1]))
			}
		})
	})
}

// hours are the scale of a strip.
func hours() {
	ui.Row().Style(s.Justify(s.SpaceBetween)).Children(func() {
		for h := dawn; h <= dusk; h += 4 {
			ui.Text(fmt.Sprintf("%d:00", h)).Style(small, s.FontSize(10.5), digits)
		}
	})
}

// theirDay is today on the card of somebody, and which calendar of this Mac is
// theirs.
func (w *webbing) theirDay(id string) {
	k := ui.Untrack(func() desk.Known { return w.person(id) })
	if k.Left != "" {
		return
	}
	works := slices.ContainsFunc(k.Accounts, func(h desk.Handle) bool {
		return h.App == string(desk.Lark) || h.App == string(desk.DingTalk) || h.App == string(desk.Slack)
	})
	day, all := ui.NewSignalFunc(desk.Calendar{}, nil), ui.NewSignalFunc([]desk.Shelf(nil), nil)
	ctx, cancel := context.WithCancel(context.Background())
	ui.OnCleanup(cancel)
	read := func() {
		go func() {
			got, err := w.svc.Calendars(ctx, []string{id}, false)
			w.post(func() {
				if ctx.Err() == nil && err == nil && len(got.People) == 1 {
					all.Set(got.Shelves)
					day.Set(got.People[0])
				}
			})
		}()
	}
	read()
	shows := func() bool { x := day.Get(); return x.Line != "" && (works || x.Shelf != "") }
	ui.Show(func() bool { return shows() || len(all.Get()) > 0 }, func() { head(w.T.Calendars.Today) })
	ui.DynamicOn(func() string { return fmt.Sprint(shows(), day.Get()) }, func(string) {
		if !ui.Untrack(shows) {
			return
		}
		x := ui.Untrack(day.Get)
		ui.Text(x.Line).Style(normal)
		if len(x.Slots) > 0 {
			ui.Column().Style(s.Margin(8, 0, 0, 0), s.Gap(4)).Children(func() {
				w.strip(x)
				hours()
				for _, y := range x.Slots {
					ui.Text(w.slotText(y)).Style(small, digits)
				}
			})
		}
	})
	ui.DynamicOn(func() string { return fmt.Sprint(day.Get().Shelf, all.Get()) }, func(string) {
		if of := ui.Untrack(all.Get); len(of) > 0 {
			w.shelfOf(id, ui.Untrack(day.Get).Shelf, of, func() {
				w.ReadShared(func() {
					if ctx.Err() == nil {
						read()
					}
				})
			})
		}
	})
}

// shelfOf chooses which calendar of this Mac is somebody's.
func (w *webbing) shelfOf(id, now string, all []desk.Shelf, done func()) {
	t, ids := w.T.Calendars, []string{""}
	names, times := map[string]string{"": t.NoShelf}, map[string]int{}
	for _, x := range all {
		times[x.Title]++
	}
	for _, x := range all {
		ids, names[x.ID] = append(ids, x.ID), x.Title
		if times[x.Title] > 1 {
			names[x.ID] = dotted(x.Title, x.From)
		}
	}
	if names[now] == "" { // it is gone from this Mac
		now = ""
	}
	v := ui.NewSignal(now)
	ui.Row().Style(s.Gap(10), s.Align(s.Center), s.Margin(8, 0, 0, 0)).Children(func() {
		ui.Text(t.Shelf).Style(small, s.Grow(1), s.MinWidth(0))
		ui.SelectNamed(v, ids, func(x string) string { return names[x] }).Label(t.Shelf).Disabled(w.locked).Style(s.Width(200), s.NoShrink(true)).OnChange(func() {
			to := v.Peek()
			go func() {
				err := w.svc.Shelve(context.Background(), id, to)
				w.post(func() {
					if err != nil {
						v.Set(now)
						w.fail(err)
						return
					}
					done()
				})
			}()
		})
	})
}
