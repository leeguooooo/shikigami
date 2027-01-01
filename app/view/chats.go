package view

import (
	"context"
	"maps"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

func matches(name, query string) bool {
	return strings.Contains(strings.ToLower(name), strings.ToLower(strings.TrimSpace(query)))
}

// stopped says whether a chat is covered but gets no answers now: one press
// goes on with it.
func stopped(c desk.Chat) bool {
	switch c.State {
	case desk.Held, desk.Yours:
		return true
	case desk.Stuck: // a picture holds nothing up, and a closed session is opened again instead
		return c.Reason != desk.ReasonUnread && c.Reason != desk.ReasonOffline
	}
	return false
}

// answered says whether a chat's switch is on.
func answered(c desk.Chat) bool {
	return c.ID != "" && c.State != desk.Off && !stopped(c)
}

// without tells of a covered chat that has no session yet: nobody wrote since
// it was handed over, or on-call answers by itself. The user can have one all
// the same, to read what was said before and deal with it.
func (m *Model) without(c desk.Chat) bool {
	return m.sessionOpens() && c.State == desk.Covered && !c.Followed && c.Session == desk.NoSession
}

// typed waits until nothing more is typed: every search asks Lark and WeChat.
// It is false when something else is looked for by then.
func typed(ctx context.Context, query string) bool {
	if strings.TrimSpace(query) == "" {
		return true
	}
	select {
	case <-ctx.Done():
		return false
	case <-time.After(300 * time.Millisecond):
		return true
	}
}

// chats is the page of them.
func (m *Model) chats() {
	if !onPhone {
		m.hall()
		return
	}
	ui.DynamicOn(func() bool { return m.folksOn.Get() && m.snap.Get().Folks }, func(on bool) {
		if !on {
			m.talkList(func() { m.jump(func() { m.folksOn.Set(true) }) })
			return
		}
		ui.Row().Style(s.Padding(12, 16, 8, 8), s.Gap(4), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			m.backButton(func() { m.folksOn.Set(false) })
			ui.Text(m.T.Folks.Title).Style(heading, oneLine)
		})
		m.sheet(m.folks)
	})
}

// talkList is the page of chats on a phone. people opens those the user knows.
func (m *Model) talkList(people func()) {
	t := m.T
	ui.DynamicOn(func() bool { return m.snap.Get().Waiting != nil }, func(tells bool) {
		tab, labels, first := m.chatTab, []string{t.Waits.Tab, t.AllTab, t.PersonTab, t.GroupTab}, 1
		if !tells {
			tab, labels, first = ui.NewSignal(0), labels[1:], 0
		}
		m.column(t.Chats, func() {
			// An older Mac has no such page to give.
			ui.Show(func() bool { return m.snap.Get().Folks }, func() { button(t.Folks.Title, icons.Users, plain, people) })
		})
		ui.Row().Style(s.Padding(0, 16, 12, 16), s.NoShrink(true)).Children(func() { ui.Segmented(tab, labels...).Label(t.Chats) })
		// The finder asks every app as soon as it shows.
		ui.DynamicOn(func() bool { return tab.Get() < first }, func(waits bool) {
			m.sheet(func() {
				if waits {
					m.whoWaits()
					return
				}
				query := ui.NewSignal("")
				ui.SearchField(query).Placeholder(t.SearchChats).Label(t.SearchChats).Style(s.Height(34))
				m.finder(query, func() int { return max(0, tab.Get()-first) }, func(desk.Chat) bool { return true }, func() bool { return true }, true, m.chatRow)
			})
		})
	})
}

// finder is the list itself, of all, of people or of groups, as far as they
// are in it. more: also those that nobody answers in yet.
func (m *Model) finder(query *ui.Signal[string], scope func() int, in func(desk.Chat) bool, more func() bool, carded bool, each func(desk.Chat)) {
	t := m.T
	found, searching := ui.NewSignalFunc([]desk.Chat(nil), nil), ui.NewSignal(0)
	// Somebody may be found by a name that does not show, such as their
	// English one.
	other := func(c desk.Chat) bool {
		q := strings.ToLower(strings.TrimSpace(query.Get()))
		return slices.ContainsFunc(found.Get(), func(f desk.Chat) bool { return f.ID == c.ID && f.Match != "" && f.Query == q })
	}
	fits := func(c desk.Chat) bool {
		return (matches(c.Name, query.Get()) || other(c)) && (scope() == 0 || (scope() == 1) == (c.Scope == desk.Person))
	}
	mine := func() []desk.Chat {
		out := slices.DeleteFunc(slices.Clone(m.snap.Get().Chats), func(c desk.Chat) bool { return !fits(c) || !in(c) })
		slices.SortStableFunc(out, func(a, b desk.Chat) int { return m.lately(b).Compare(m.lately(a)) })
		return out
	}
	others := func() []desk.Chat {
		if !more() {
			return nil
		}
		out := slices.DeleteFunc(slices.Clone(found.Get()), func(c desk.Chat) bool { return !fits(c) || !m.linked(bond(c.App)) || m.chatOf(c.ID).ID != "" })
		// Who left the company comes last.
		slices.SortStableFunc(out, func(a, b desk.Chat) int {
			if x := m.gone(a.Who); x == m.gone(b.Who) {
				return 0
			} else if x {
				return 1
			}
			return -1
		})
		return out
	}
	m.twins = ui.NewMemoFunc(func() map[string]bool {
		n, out := map[string]int{}, map[string]bool{}
		for _, c := range slices.Concat(mine(), others()) {
			if n[alike(c)]++; n[alike(c)] > 1 {
				out[alike(c)] = true
			}
		}
		return out
	}, maps.Equal)
	// Lark answers at once and WeChat after seconds: each shows as it comes.
	round, stop := 0, func() {}
	look := func(q string) {
		stop()
		var ctx context.Context
		ctx, stop = context.WithCancel(context.Background())
		round++
		mine, first := round, true
		for _, app := range m.searched() {
			for _, kind := range []desk.Scope{desk.Person, desk.Group} {
				searching.Update(func(n int) int { return n + 1 })
				go func() {
					var p desk.Page
					if typed(ctx, q) {
						p, _ = m.svc.Find(ctx, app, kind, q)
					}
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
	ui.Watch(query.Get, func(q, _ string) {
		if q != "" || ui.Untrack(more) { // going from session to session asks no app
			look(q)
		}
	})
	// Only Lark says that there is no chat yet.
	seen := m.lookFor(query.Get, func(string) bool { return m.narrow() }, []desk.App{desk.Lark}, func(desk.Found) {})
	never := func() []desk.Found {
		if scope() == 2 || !more() {
			return nil
		}
		return slices.DeleteFunc(slices.Clone(seen.Get().found), func(p desk.Found) bool { return !p.Never })
	}
	// The last words are asked for as the list changes, and with each new message.
	ui.Watch(func() string {
		var b strings.Builder
		for _, c := range mine() {
			b.WriteString(c.ID + c.Last.String())
		}
		return b.String()
	}, func(string, string) {
		if !carded { // only those rows have them
			m.hear(ui.Untrack(mine))
		}
	})
	list := func(title string, of func() []desk.Chat) {
		key := func(c desk.Chat) string { return c.ID }
		ui.Show(func() bool { return len(of()) > 0 }, func() {
			if carded {
				ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
					if title != "" {
						ui.Box().Style(s.Padding(0, 4)).Children(func() { caption(title) })
					}
					ui.Column().Style(card).Children(func() {
						ui.For(of, key, func(c desk.Chat) {
							between(func() bool { l := of(); return len(l) == 0 || l[0].ID == c.ID })
							each(c)
						})
					})
				})
				return
			}
			ui.Column().Style(s.Gap(1), s.NoShrink(true)).Children(func() {
				if title != "" {
					ui.Box().Style(s.Padding(6, 10)).Children(func() { caption(title) })
				}
				ui.For(of, key, each)
			})
		})
	}
	list("", mine)
	list(t.NotCovered, others)
	ui.Show(func() bool { return len(never()) > 0 }, func() {
		section(t.Seek.Never, func() {
			ui.For(never, func(p desk.Found) string { return p.Key }, func(p desk.Found) {
				between(func() bool { l := never(); return len(l) == 0 || l[0].Key == p.Key })
				ui.Row().Style(row, s.Padding(9, 16)).Children(func() {
					m.portrait(p.Key, p.Name, false, 32)
					ui.Text(p.Name).Style(strong, oneLine)
					ui.Text(dotted(p.Match, p.Team)).Style(small, oneLine)
				})
			})
		})
	})
	ui.Show(func() bool { return searching.Get() > 0 }, func() {
		ui.Row().Style(s.Gap(10), s.Justify(s.Center)).Children(func() {
			ui.Spinner().Style(s.Width(14), s.Height(14))
			ui.Text(t.Searching).Style(small)
		})
	})
	ui.Show(func() bool { return searching.Get() == 0 && len(mine())+len(others())+len(never()) == 0 }, func() {
		ui.DynamicOn(func() string {
			q := strings.TrimSpace(query.Get())
			if q == "" {
				return ""
			}
			var in []string
			for _, c := range m.snap.Get().Apps {
				if c.Connected && slices.Contains(m.searched(), c.App) {
					in = append(in, m.appName(c.App))
				}
			}
			if len(in) == 0 {
				return ""
			}
			return t.Seek.NotFound(q, strings.Join(in, t.Seek.And))
		}, func(where string) {
			if where == "" && strings.TrimSpace(ui.Untrack(query.Get)) == "" {
				how := t.Talks.EmptySub
				if carded || !ui.Untrack(m.gives) {
					how = ""
				}
				nothing(icons.MessagesSquare, t.Talks.Empty, how, nil)
				return
			}
			nothing(icons.Search, t.NoMatch, where, nil)
		})
	})
}

// searched are the apps to look for chats in.
func (m *Model) searched() []desk.App {
	if ui.Untrack(m.snap.Get).Apps == nil { // too old to say
		return []desk.App{desk.Lark, desk.WeChat}
	}
	return ui.Untrack(func() []desk.App {
		return slices.DeleteFunc(slices.Clone(desk.Apps), func(a desk.App) bool { return !m.linked(bond(a)) })
	})
}

// chatRow is a chat on a phone: who answers there stands below the name, and
// a press on it opens the sheet with everybody who can.
func (m *Model) chatRow(c desk.Chat) {
	t := m.T
	now := func() desk.Chat {
		if x := m.chatOf(c.ID); x.ID != "" {
			return x
		}
		return c
	}
	menu := func(menu *ui.Menu) { m.chatMenu(menu, ui.Untrack(now)) }
	load := func() carried {
		return carried{do: desk.GiveChat, id: c.ID, name: c.Name, app: c.App, from: m.byOf(now())}
	}
	ui.Row().Style(row, s.Padding(9, 16), s.Align(s.Start)).ContextMenu(menu).Children(func() {
		m.badged(c, 36)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Row().Style(s.Gap(6), s.Align(s.Center)).Children(func() {
				ui.Text(c.Name).Style(strong, oneLine)
				if c.Match != "" {
					ui.Text(c.Match).Style(small, oneLine)
				}
				m.pills(c.Who, now)
				ui.Spacer()
				ui.Text(func() string { return m.clock(now().Last) }).Style(small, digits, s.NoShrink(true))
			})
			ui.Show(func() bool {
				x := now()
				text, _ := m.ended(x)
				return text != "" || x.State == desk.Stuck || x.State == desk.Yours || x.Giving != nil && x.Giving.State == "trouble"
			}, func() {
				ui.Text(func() string { x, _ := m.lastLine(now()); return x }).Style(small, s.MaxLines(2), s.TextColor(func() s.Color { _, ink := m.lastLine(now()); return ink }))
			})
			ui.Show(func() bool { x := now().Share; return x != nil && x.AI > 0 }, func() {
				ui.Text(func() string { return m.shareOf(now()) }).Style(small, oneLine)
			})
			m.muchSaid(c, now, 0)
			ui.For(func() []desk.Affair { return m.apart(now()) }, func(x desk.Affair) string { return x.ID + x.Title + x.Waits }, func(x desk.Affair) { m.affair(c, x, now) })
			ui.Row().Style(s.Gap(8), s.Align(s.Center), s.Margin(0, 0, 0, -6)).Children(func() {
				ui.Show(func() bool { return len(m.apart(now())) > 0 }, func() { ui.Text(t.Talks.Other).Style(small, oneLine, s.Padding(0, 0, 0, 6)) })
				m.who(load, now, func() *desk.Giving { return now().Giving })
				ui.Spacer()
				m.answerAgain(c, now)
			})
		})
		// An older service lets nobody choose, and has no sheet to hold this.
		ui.Show(func() bool { return !m.gives() }, func() { iconButton(icons.Ellipsis, t.More+" "+c.Name, nil).Menu(menu) })
	})
}

// coverRow is a chat to choose in the first use, with a switch alone.
func (m *Model) coverRow(c desk.Chat) {
	now := func() desk.Chat { return m.chatOf(c.ID) }
	ui.Row().Style(row, s.Padding(9, 16)).Children(func() {
		m.badged(c, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Row().Style(s.Gap(6)).Children(func() {
				ui.Text(c.Name).Style(strong, oneLine)
				if c.Match != "" {
					ui.Text(c.Match).Style(small, oneLine)
				}
				m.goneMark(c.Who)
			})
			ui.Text(dotted(m.T.Kind(c.App, c.Scope), c.Account)).Style(small, oneLine)
		})
		m.toggle(m.T.Cover+" "+c.Name, func() bool { return answered(now()) }, func(on bool) {
			m.about(c, map[bool]desk.Verb{true: desk.Cover, false: desk.Hold}[on])()
		})
	})
}

func (m *Model) about(c desk.Chat, do desk.Verb) func() {
	return func() { m.Do(desk.Action{Do: do, ID: c.ID, App: c.App, Name: c.Name, Scope: c.Scope}) }
}

// chatMenu is the rest of what can be set for a chat.
func (m *Model) chatMenu(menu *ui.Menu, c desk.Chat) {
	t := m.T
	if c.ID == "" {
		return
	}
	if m.chatOf(c.ID).ID == "" { // only found: nothing else can be set yet
		if !m.locked.Peek() {
			menu.Item(t.Cover).OnClick(m.about(c, desk.Cover))
			menu.Item(t.KeepOut).OnClick(m.about(c, desk.Hold))
		}
		return
	}
	if !m.locked.Peek() {
		on := answered(c)
		menu.Item(t.Cover).Checked(on).OnClick(m.about(c, map[bool]desk.Verb{true: desk.Hold, false: desk.Cover}[on]))
	}
	if of := (subject{"person", c.Who, c.Name}); of.Key != "" || c.Scope == desk.Group {
		if c.Scope == desk.Group {
			of = subject{"group", c.ID, c.Name}
		}
		menu.Item(t.Daily.Recent).OnClick(func() { m.dayOf(of, "") })
		menu.Separator()
	}
	flip := func(on bool, set, unset desk.Verb) func() {
		if on {
			return m.about(c, unset)
		}
		return m.about(c, set)
	}
	if m.locked.Peek() {
		if !m.chatOpens(c.App) {
			return
		}
		menu.Item(t.OpenChat[c.App]).OnClick(m.about(c, desk.OpenChat))
		return
	}
	if c.State == desk.Stuck && !stopped(c) {
		menu.Item(t.Resume).OnClick(m.about(c, desk.Cover))
		menu.Separator()
	}
	if m.tunes(c) {
		menu.Item(t.Tune.Item).OnClick(func() { m.tuning.Set(&c) })
	}
	if c.Followed && len(c.Levels) == 0 { // else it is one of them
		menu.Item(t.Review).Checked(c.Review).OnClick(flip(c.Review, desk.ReviewOn, desk.Direct))
	}
	menu.Item(t.KeepOut).Checked(c.State == desk.Held).OnClick(flip(c.State == desk.Held, desk.Hold, desk.Admit))
	if m.narrow() { // what is left shows something on the Mac, or is set up there
		if c.Followed {
			menu.Item(t.Leave).Danger().OnClick(m.about(c, desk.Leave))
		}
		return
	}
	menu.Item(t.TrustIt).Checked(c.Trusted).OnClick(flip(c.Trusted, desk.Trust, desk.Distrust))
	menu.Separator()
	if c.Session == desk.Closed {
		menu.Item(t.Reopen).OnClick(m.about(c, desk.Reopen))
	} else if c.Session != desk.NoSession && m.sessionOpens() {
		menu.Item(t.OpenSession).OnClick(m.about(c, desk.OpenSession))
	} else if m.without(c) {
		menu.Item(t.NewSession).OnClick(m.about(c, desk.OpenSession))
	}
	if m.chatOpens(c.App) {
		menu.Item(t.OpenChat[c.App]).OnClick(m.about(c, desk.OpenChat))
	}
	if c.Followed {
		menu.Separator()
		menu.Item(t.Leave).Danger().OnClick(m.about(c, desk.Leave))
	}
}
