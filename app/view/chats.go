package view

import (
	"context"
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

func matches(name, query string) bool {
	return strings.Contains(strings.ToLower(name), strings.ToLower(strings.TrimSpace(query)))
}

// answered says whether a chat's switch is on.
func answered(c desk.Chat) bool {
	return c.ID != "" && c.State != desk.Held && c.State != desk.Off
}

// under is the line below a chat's name.
func (m *Model) under(c desk.Chat) string {
	t, kind := m.T, m.T.Kind(c.App, c.Scope)
	switch c.State {
	case desk.Stuck:
		return kind + " · " + t.Reasons[c.Reason]
	case desk.Yours:
		return kind + " · " + t.Yours
	}
	return kind
}

// chats is one list to find a chat in and switch it on or off.
func (m *Model) chats() {
	t := m.T
	query, scope := ui.NewSignal(""), ui.NewSignal(0)
	found, searching := ui.NewSignalFunc([]desk.Chat(nil), nil), ui.NewSignal(0)
	fits := func(c desk.Chat) bool {
		return matches(c.Name, query.Get()) && (scope.Get() == 0 || (scope.Get() == 1) == (c.Scope == desk.Person))
	}
	mine := func() []desk.Chat {
		out := slices.DeleteFunc(slices.Clone(m.snap.Get().Chats), func(c desk.Chat) bool { return !fits(c) })
		slices.SortStableFunc(out, func(a, b desk.Chat) int { return rank(a) - rank(b) })
		return out
	}
	others := func() []desk.Chat {
		return slices.DeleteFunc(slices.Clone(found.Get()), func(c desk.Chat) bool { return !fits(c) || m.chatOf(c.ID).ID != "" })
	}
	// Lark answers at once and WeChat after seconds: each shows as it comes.
	round := 0
	look := func(q string) {
		round++
		mine, first := round, true
		for _, app := range []desk.App{desk.Lark, desk.WeChat} {
			for _, kind := range []desk.Scope{desk.Person, desk.Group} {
				searching.Update(func(n int) int { return n + 1 })
				go func() {
					p, _ := m.svc.Find(context.Background(), app, kind, q)
					m.post(func() {
						searching.Update(func(n int) int { return n - 1 })
						if round != mine {
							return
						}
						if first {
							found.Set(p.Items)
						} else {
							found.Update(func(all []desk.Chat) []desk.Chat { return append(slices.Clone(all), p.Items...) })
						}
						first = false
					})
				}()
			}
		}
	}
	ui.Watch(query.Get, func(q, _ string) { look(q) })
	column(t.Chats, func() { ui.Segmented(scope, t.AllTab, t.PersonTab, t.GroupTab).Label(t.Chats) })
	sheet(func() {
		ui.SearchField(query).Placeholder(t.SearchChats).Label(t.SearchChats).Style(s.Height(34))
		list := func(title string, of func() []desk.Chat) {
			ui.Show(func() bool { return len(of()) > 0 }, func() {
				section(func() string { return title + "  " + itoa(len(of())) }, func() {
					ui.For(of, func(c desk.Chat) string { return c.ID }, func(c desk.Chat) {
						between(func() bool { l := of(); return len(l) == 0 || l[0].ID == c.ID })
						m.chatRow(c)
					})
				})
			})
		}
		list(t.Covered, mine)
		list(t.NotCovered, others)
		ui.Show(func() bool { return searching.Get() > 0 }, func() {
			ui.Row().Style(s.Gap(10), s.Justify(s.Center)).Children(func() {
				ui.Spinner().Style(s.Width(14), s.Height(14))
				ui.Text(t.Searching).Style(small)
			})
		})
		ui.Show(func() bool { return searching.Get() == 0 && len(mine())+len(others()) == 0 }, func() {
			nothing(icons.Search, t.NoMatch, "", nil)
		})
	})
}

// rank puts what needs a look first.
func rank(c desk.Chat) int {
	switch {
	case c.State == desk.Stuck:
		return 0
	case answered(c):
		return 1
	}
	return 2
}

func (m *Model) chatRow(c desk.Chat) {
	t := m.T
	now := func() desk.Chat { return m.chatOf(c.ID) }
	// One that was only found: on if everything in its app is covered.
	on := func() bool {
		if x := now(); x.ID != "" {
			return answered(x)
		}
		return answered(c)
	}
	ui.Row().Style(row, s.Padding(9, 16)).ContextMenu(func(menu *ui.Menu) { m.chatMenu(menu, ui.Untrack(now)) }).Children(func() {
		face(c.Name, c.Scope == desk.Group, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Row().Style(s.Gap(6)).Children(func() {
				ui.Text(c.Name).Style(strong, oneLine)
				ui.Show(func() bool { return now().Review }, func() { pill(t.Review, toneAccent) })
				ui.Show(func() bool { return now().Trusted }, func() { pill(t.Trusted, toneGood) })
			})
			ui.Text(func() string {
				if x := now(); x.ID != "" {
					return m.under(x)
				}
				return m.under(c)
			}).Style(small, oneLine, s.TextColor(func() s.Color {
				if now().State == desk.Stuck {
					return amber
				}
				return s.Palette.TextMuted
			}))
		})
		ui.Show(func() bool { return now().ID != "" }, func() {
			iconButton(icons.Ellipsis, t.More+" "+c.Name, nil).Menu(func(menu *ui.Menu) { m.chatMenu(menu, ui.Untrack(now)) })
		})
		m.toggle(t.Cover+" "+c.Name, on, func(on bool) {
			if on {
				m.about(c, desk.Cover)()
			} else {
				m.about(c, desk.Hold)()
			}
		})
	})
}

func (m *Model) about(c desk.Chat, do desk.Verb) func() {
	return func() { m.Do(desk.Action{Do: do, ID: c.ID, App: c.App, Name: c.Name}) }
}

// chatMenu is the rest of what can be set for a chat.
func (m *Model) chatMenu(menu *ui.Menu, c desk.Chat) {
	t := m.T
	if c.ID == "" {
		return
	}
	flip := func(on bool, set, unset desk.Verb) func() {
		if on {
			return m.about(c, unset)
		}
		return m.about(c, set)
	}
	if m.locked.Peek() {
		if onPhone {
			return
		}
		menu.Item(t.OpenChat[c.App]).OnClick(m.about(c, desk.OpenChat))
		return
	}
	if c.State == desk.Yours || c.State == desk.Stuck {
		menu.Item(t.Resume).OnClick(m.about(c, desk.Cover))
		menu.Separator()
	}
	if c.Followed {
		menu.Item(t.Review).Checked(c.Review).OnClick(flip(c.Review, desk.ReviewOn, desk.Direct))
	}
	if onPhone { // what is left shows something on the Mac, or is set up there
		if c.Followed {
			menu.Item(t.Leave).Danger().OnClick(m.about(c, desk.Leave))
		} else if c.State != desk.Off {
			menu.Item(t.TurnOff).OnClick(m.about(c, desk.TurnOff))
		}
		return
	}
	menu.Item(t.TrustIt).Checked(c.Trusted).OnClick(flip(c.Trusted, desk.Trust, desk.Distrust))
	menu.Separator()
	if c.Session == desk.Closed {
		menu.Item(t.Reopen).OnClick(m.about(c, desk.Reopen))
	} else if c.Session != desk.NoSession {
		menu.Item(t.OpenSession).OnClick(m.about(c, desk.OpenSession))
	}
	menu.Item(t.OpenChat[c.App]).OnClick(m.about(c, desk.OpenChat))
	menu.Separator()
	if c.Followed {
		menu.Item(t.Leave).Danger().OnClick(m.about(c, desk.Leave))
	} else if c.State != desk.Off {
		menu.Item(t.TurnOff).OnClick(m.about(c, desk.TurnOff))
	}
}
