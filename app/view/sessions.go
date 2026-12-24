package view

import (
	"fmt"
	"slices"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

const (
	week = 7 * 24 * time.Hour
	// few is how many sessions of a project show before it is unfolded.
	few = 5
	// The groups that are not a project's; no directory is called that.
	waitingGroup, pinnedGroup, olderGroup = "/waiting", "/pinned", "/older"
)

// group is the sessions of a project, newest first.
type group struct {
	name  string
	shown []desk.Thread
	rest  int // folded away
}

// fold puts sessions under their projects, in the order of the last one used.
// Without a query, what is older than a week or beyond the first few waits
// for a click. Projects with nothing newer come after olderGroup.
func fold(items []desk.Thread, now time.Time, whole bool, open map[string]bool) []group {
	var order []string
	by := map[string][]desk.Thread{}
	for _, x := range items {
		name := x.Project
		if x.Pinned {
			name = pinnedGroup
		}
		if x.State == desk.Waiting {
			name = waitingGroup
		}
		if by[name] == nil {
			order = append(order, name)
		}
		by[name] = append(by[name], x)
	}
	for _, first := range []string{pinnedGroup, waitingGroup} {
		if i := slices.Index(order, first); i > 0 {
			order = slices.Insert(slices.Delete(order, i, i+1), 0, first)
		}
	}
	var recent, older []group
	for _, name := range order {
		g := group{name: name}
		if all := by[name]; whole || open[name] || name == pinnedGroup {
			g.shown = all
		} else {
			for _, x := range all {
				// What is open always shows.
				if x.State != desk.Closed || now.Sub(x.Last) < week && len(g.shown) < few {
					g.shown = append(g.shown, x)
				}
			}
			g.rest = len(all) - len(g.shown)
		}
		if len(g.shown) == 0 || open[name] && now.Sub(g.shown[0].Last) >= week && !whole && name != pinnedGroup && g.shown[0].State == desk.Closed {
			older = append(older, g)
		} else {
			recent = append(recent, g)
		}
	}
	if len(older) == 0 {
		return recent
	}
	recent = append(recent, group{name: olderGroup, rest: len(older)})
	if open[olderGroup] {
		recent = append(recent, older...)
	}
	return recent
}

// sessions finds any session on this Mac and goes back to it.
func (m *Model) sessions() {
	t := m.T
	open := ui.NewSignalFunc(map[string]bool{}, nil)
	toggle := func(name string) {
		open.Update(func(was map[string]bool) map[string]bool {
			next := map[string]bool{name: !was[name]}
			for k, v := range was {
				if k != name {
					next[k] = v
				}
			}
			return next
		})
	}
	groups := ui.NewMemoFunc(func() []group {
		return fold(m.past.Get().Items, m.now.Get(), m.wanted.Get() != "", open.Get())
	}, nil)
	at := func(name string) group { return find(groups.Get(), func(g group) bool { return g.name == name }) }
	ui.Watch(func() string { return fmt.Sprint(m.all.Get(), m.wanted.Get()) }, func(_, before string) {
		if before == "" {
			m.remember(0)
		} else {
			m.remember(200 * time.Millisecond)
		}
	})

	column(t.Sessions2, nil)
	sheet(func() {
		ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
			ui.SearchField(m.wanted).Placeholder(t.SearchSessions).Label(t.SearchSessions).Style(s.Height(34))
			ui.Box().Style(s.Padding(0, 4)).Children(func() { ui.Text(t.SessionsSub).Style(small) })
		})
		ui.Show(func() bool { return m.past.Get().Reading }, func() {
			ui.Row().Style(s.Gap(10), s.Padding(0, 4), s.Align(s.Center), s.NoShrink(true)).Children(func() {
				ui.Spinner().Style(s.Width(14), s.Height(14))
				ui.Text(t.ReadingSessions).Style(small)
			})
		})
		ui.For(groups.Get, func(g group) string { return g.name }, func(g group) {
			if g.name == olderGroup {
				ui.Row().Style(s.NoShrink(true)).Children(func() {
					button(func() string { return t.OlderProjects(at(olderGroup).rest) }, nil, bare, func() { toggle(olderGroup) })
				})
				return
			}
			name := g.name
			title := name
			switch name {
			case pinnedGroup:
				title = t.Pinned
			case waitingGroup:
				title = t.WaitForYou
			}
			section(title, func() {
				ui.For(func() []desk.Thread { return at(name).shown }, threadKey, func(x desk.Thread) {
					between(func() bool { l := at(name).shown; return len(l) == 0 || l[0].ID == x.ID })
					m.thread(x)
				})
				ui.Show(func() bool { return at(name).rest > 0 }, func() {
					ui.Show(func() bool { return len(at(name).shown) > 0 }, line)
					ui.Row().Style(s.Padding(4, 8)).Children(func() {
						button(func() string { return t.Older(at(name).rest) }, nil, bare, func() { toggle(name) })
					})
				})
			})
		})
		ui.Show(func() bool { p := m.past.Get(); return len(p.Items) == 0 && !p.Reading }, func() {
			ui.DynamicOn(func() bool { return m.wanted.Get() == "" }, func(none bool) {
				if none {
					nothing(icons.SquareTerminal, t.NoSessions, t.NoSessionsSub, nil)
				} else {
					nothing(icons.Search, t.NoMatch, "", nil)
				}
			})
		})
		ui.Show(func() bool { return m.wanted.Get() == "" && (m.past.Get().Hidden > 0 || m.all.Get()) }, func() {
			ui.Row().Style(s.Gap(8), s.Align(s.Center), s.Padding(0, 4), s.NoShrink(true)).Children(func() {
				ui.Text(func() string {
					if m.all.Get() {
						return t.ShownAll
					}
					return t.HiddenSessions(m.past.Get().Hidden)
				}).Style(small, s.Grow(1), s.MinWidth(0))
				button(func() string {
					if m.all.Get() {
						return t.ShowFewer
					}
					return t.ShowAll
				}, nil, plain, func() { m.all.Update(func(on bool) bool { return !on }) })
			})
		})
		ui.Show(func() bool { return m.past.Get().More > 0 }, func() {
			ui.Text(func() string { return t.MoreSessions(m.past.Get().More) }).Style(small, s.Padding(0, 4))
		})
	})
}

// threadKey changes with what a row shows.
func threadKey(x desk.Thread) string {
	return fmt.Sprint(x.ID, x.Name, x.State, x.In, x.Chat, x.Last.Unix(), x.Pinned, x.Missing, x.Background)
}

func (m *Model) thread(x desk.Thread) {
	t, on := m.T, x.State == desk.Idle || x.State == desk.Working || x.State == desk.Waiting
	ui.Row().Style(row, s.Padding(9, 16)).Children(func() {
		look := toneQuiet
		switch x.State {
		case desk.Waiting:
			look = toneWait
		case desk.Working:
			look = toneAccent
		case desk.Idle:
			look = toneGood
		}
		glyph(icons.SquareTerminal, look, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(x.Name).Style(strong, oneLine)
			ui.Text(func() string {
				var parts []string
				if on {
					parts = append(parts, t.Sessions[x.State])
					if x.Background {
						parts = append(parts, t.InBackground)
					}
					if x.In != "" && x.In != "Rex" {
						parts = append(parts, t.In(x.In))
					}
				}
				if x.Chat != "" {
					parts = append(parts, t.Follows(x.Chat))
				}
				parts = append(parts, m.ago(x.Last)())
				if x.Agent == "codex" {
					parts = append(parts, "Codex")
				}
				if x.Missing {
					parts = append(parts, t.DirGone)
				} else {
					parts = append(parts, tilde(x.Dir))
				}
				return dotted(parts...)
			}).Style(small, oneLine)
		})
		pin, pinned := t.Pin, desk.Pin
		if x.Pinned {
			pin, pinned = t.Unpin, desk.Unpin
		}
		p := iconButton(icons.Pin, pin+" "+x.Name, func() { m.Do(desk.Action{Do: pinned, ID: x.ID, Name: x.Name}) })
		if x.Pinned {
			p.Style(s.TextColor(accent))
		}
		if on {
			iconButton(icons.X, t.CloseSession+" "+x.Name, func() { m.Do(desk.Action{Do: desk.Close, ID: x.ID, Name: x.Name}) }).Disabled(m.locked)
		} else {
			iconButton(icons.Copy, t.CopyCommand, func() { m.copy(x.Command) }).Disabled(x.Missing)
		}
		label := t.Open
		if on {
			label = t.GoTo
		}
		button(label, nil, plain, func() { m.Do(desk.Action{Do: desk.Open, ID: x.ID, Name: x.Name}) }).Label(label + " " + x.Name).Disabled(x.Missing).Style(s.Width(68))
	})
}
