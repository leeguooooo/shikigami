package view

import (
	"fmt"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/command"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

const barHeight = 52

// Main is the app's window.
func (m *Model) Main() {
	c := ui.Current()
	c.SetThemes(themes())
	m.say = func(t ui.Toast) { c.AddToast(t) }
	vibrant := c.Vibrancy()
	c.Root().Style(s.Dynamic(func() s.Attr {
		if vibrant.Get() {
			return s.Background(s.Transparent)
		}
		return s.Attr{}
	}))
	ui.DynamicOn(m.spoken.Get, func(string) { m.window(vibrant) })
}

func (m *Model) window(vibrant ui.Reader[bool]) {
	ui.Row().Style(s.Width(s.Fill), s.Height(s.Fill), s.Align(s.Stretch)).Children(func() {
		m.sidebar(vibrant)
		rule()
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Background(pageColor)).Children(func() {
			ui.DynamicOn(m.phase.Get, func(p phase) {
				switch p {
				case loading:
					m.skeleton()
				case failed:
					// Going back to a session needs nobody to be on call.
					ui.DynamicOn(func() bool { return m.fault.Get() == desk.NotSetUp && m.page.Get() == pageSessions }, func(only bool) {
						if only {
							m.sessions()
							return
						}
						ui.Box().Style(s.Height(barHeight), s.NoShrink(true)).DragWindow()
						ui.DynamicOn(m.fault.Get, m.failure)
					})
				default:
					ui.DynamicOn(m.page.Get, func(page string) {
						switch page {
						case pageChats:
							m.chats()
						case pageSessions:
							m.sessions()
						case pageMail:
							m.mail()
						case pagePeople:
							m.people()
						case pageSettings:
							m.settings()
						default:
							m.home()
						}
					})
				}
			})
		})
	})
	m.asking()
	m.pairing()
	m.palette()
}

// failure is the whole page while there is no service to show.
func (m *Model) failure(why desk.Fault) {
	w := m.T.Failures[why]
	nothing(icons.Unplug, w.Title, w.Body, func() {
		ui.Row().Style(s.Gap(8)).Children(func() {
			if why == desk.Missing || why == desk.NotSetUp || why == desk.AppOld {
				button(m.T.HowTo, icons.ExternalLink, plain, func() { _ = mygo.Shell.OpenExternal(guide) })
			}
			button(w.Fix, icons.RefreshCw, primary, m.Reload)
		})
	})
}

const guide = "https://github.com/leeguooooo/shikigami#readme"

func (m *Model) sidebar(vibrant ui.Reader[bool]) {
	t := m.T
	ui.Column().Style(s.Width(212), s.NoShrink(true), s.Dynamic(func() s.Attr {
		if vibrant.Get() {
			return s.Background(sideColor)
		}
		return s.Background(s.Palette.Surface)
	})).Children(func() {
		ui.Box().Style(s.Height(barHeight), s.NoShrink(true)).DragWindow()
		ui.Sidebar(m.page, func() {
			ui.SidebarItem(pageHome, icons.House, t.Home).Children(func() {
				ui.Show(func() bool { return m.phase.Get() == ready && len(due(m.snap.Get().Asks)) > 0 }, func() {
					ui.Badge(func() string { return fmt.Sprint(len(due(m.snap.Get().Asks))) }).
						Style(s.Background(s.LightDark(s.Hex("#d0453e"), s.Hex("#d0453e"))), s.TextColor(s.RGB(255, 255, 255)), s.FontWeight(s.Semibold))
				})
			})
			ui.SidebarItem(pageChats, icons.MessagesSquare, t.Chats)
			ui.SidebarItem(pageSessions, icons.SquareTerminal, t.Sessions2)
			ui.Show(func() bool { return m.snap.Get().Mail != nil }, func() { ui.SidebarItem(pageMail, icons.Mail, t.Mail) })
			ui.SidebarItem(pagePeople, icons.Users, t.People)
			ui.SidebarItem(pageSettings, icons.Settings, t.Settings)
		}).Label(t.AppName).Style(s.Grow(1), s.Padding(4, 10), s.Background(s.Transparent))
		m.status()
	})
}

// status is how things are and the switch for all of it, on every page.
func (m *Model) status() {
	ui.Show(func() bool { return m.phase.Get() == ready }, func() {
		ui.Row().Style(s.Margin(10), s.Padding(8, 8, 8, 12), s.Gap(10), s.Radius(10), s.Background(quiet), s.NoShrink(true)).Children(func() {
			ui.Box().Style(s.Width(8), s.Height(8), s.Radius(4), s.NoShrink(true), s.Background(func() s.Color { return m.mood().tone.ink }))
			ui.Text(func() string { return m.mood().title }).Style(strong, oneLine, s.Grow(1))
			ui.DynamicOn(func() bool { return m.snap.Get().Paused }, func(paused bool) {
				if paused {
					iconButton(icons.Play, m.T.ResumeAll, m.Toggle).Disabled(m.locked)
				} else {
					iconButton(icons.Pause, m.T.PauseAll, m.Toggle).Disabled(m.locked)
				}
			})
		})
	})
}

type mood struct {
	title, sub string
	tone       tone
	icon       *ui.SVG // nil for the app's fox: nothing is out of the ordinary
}

// face is the mood as a picture.
func (m *Model) face(size float32) {
	ui.DynamicOn(func() *ui.SVG { return m.mood().icon }, func(icon *ui.SVG) {
		if icon == nil {
			ui.Image(icons.Fox).Style(s.Width(size), s.Height(size), s.NoShrink(true))
			return
		}
		glyph(icon, ui.Untrack(m.mood).tone, size)
	})
}

// mood is the state of everything in one line, the worst first.
func (m *Model) mood() mood {
	x, t := m.snap.Get(), m.T
	switch {
	case x.Fault != desk.NoFault:
		return mood{t.FaultTitle, t.FaultBody[x.Fault], toneBad, icons.Unplug}
	case x.Paused:
		return mood{t.PausedAll, t.PausedSub, toneWait, icons.Pause}
	case x.Trial:
		return mood{t.Trying, t.TryingSub, toneAccent, icons.PencilLine}
	case !x.All && !x.WeChatAll && m.covered() == 0:
		return mood{t.Standby, t.StandbySub, toneQuiet, nil}
	case x.All:
		return mood{t.OnDuty, t.LookingAfterAll, toneGood, nil}
	}
	return mood{t.OnDuty, t.LookingAfter(m.covered()), toneGood, nil}
}

// column is the top of a page, in the place of a title bar, in line with the
// sheet below it.
func column(title string, end func()) {
	if onPhone {
		ui.Row().Style(s.Padding(12, 16, 8, 20), s.Gap(8), s.NoShrink(true)).Children(func() {
			ui.Text(title).Style(s.FontSize(30), s.FontWeight(s.Bold), s.LineHeight(1.3), s.NoWrap(true), s.Grow(1))
			if end != nil {
				end()
			}
		})
		return
	}
	ui.Column().DragWindow().Style(s.Height(barHeight), s.NoShrink(true)).Children(func() {
		ui.Row().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Height(barHeight), s.Padding(0, 24, 0, 28), s.Gap(8)).Children(func() {
			ui.Text(title).Style(heading, s.NoWrap(true))
			ui.Spacer()
			if end != nil {
				end()
			}
		})
	})
}

// sheet is a page that scrolls, its content no wider than reads well.
func sheet(fn func()) {
	ui.ScrollView().Style(s.Grow(1), s.MinHeight(0)).Children(func() {
		side := float32(24)
		if onPhone {
			side = 16
		}
		ui.Column().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Padding(4, side, 40, side), s.Gap(28)).Children(fn)
	})
}

func (m *Model) skeleton() {
	block := func(w s.Length, h float32) {
		ui.Box().Style(s.Width(w), s.Height(h), s.Radius(6), s.Background(quiet), s.NoShrink(true))
	}
	column("", nil)
	ui.Column().Label(m.T.Loading).Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Padding(4, 24), s.Gap(28)).Children(func() {
		ui.Row().Style(s.Gap(16)).Children(func() {
			ui.Spinner().Style(s.Width(20), s.Height(20), s.Margin(0, 16))
			ui.Column().Style(s.Gap(10)).Children(func() {
				ui.Text(m.T.Loading).Style(heading)
				block(s.Px(220), 12)
			})
		})
		for _, n := range []int{2, 3} {
			ui.Column().Style(s.Gap(10)).Children(func() {
				block(s.Px(84), 12)
				ui.Column().Style(card).Children(func() {
					for i := range n {
						if i > 0 {
							line()
						}
						ui.Row().Style(row, s.Padding(16)).Children(func() {
							block(s.Px(36), 36)
							ui.Column().Style(s.Gap(8), s.Grow(1)).Children(func() {
								block(s.Percent(float32(34+i*9)), 12)
								block(s.Percent(float32(62-i*8)), 10)
							})
						})
					}
				})
			})
		}
	})
}

// asking shows the service's question before anything happens.
func (m *Model) asking() {
	ui.DialogFor(m.question, func(q *desk.Question, panel ui.Element) {
		w := m.T.Ask[q.Action.Do]
		if w.Title == nil {
			return
		}
		title := w.Title(q.Action.Name)
		width := float32(440)
		if onPhone {
			width = 340
		}
		panel.Label(title).Style(s.Width(width), s.Padding(24), s.Gap(8), s.Radius(14))
		ui.Text(title).Style(s.FontSize(16), s.FontWeight(s.Semibold), s.LineHeight(1.45))
		about := w.Body(q.Action.App)
		if q.Action.Do == desk.Close {
			about = m.T.CloseWhy(q.Why, q.Detail) + m.T.Space + about
		}
		ui.Text(about).Style(normal, s.TextColor(s.Palette.TextMuted))
		if q.Detail != "" && q.Action.Do != desk.Close {
			ui.ScrollView().Style(s.MaxHeight(260), s.Margin(8, 0, 0, 0), s.Padding(12, 14), s.Radius(10), s.Background(quiet)).Children(func() {
				ui.Text(q.Detail).Style(normal).Selectable()
			})
		}
		ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(12, 0, 0, 0)).Children(func() {
			no := button(m.T.Cancel, nil, plain, m.dismiss)
			yes := button(w.Yes, nil, primary, func() { m.confirm(q) }).Disabled(m.sending)
			if w.Danger {
				yes.Style(s.Background(s.Hex("#c93a34")), s.Hover(s.Background(s.Hex("#b5322d"))), s.TextColor(s.RGB(255, 255, 255)))
			}
			// Return never agrees by itself: the yes takes a move first.
			no.Focus()
		})
	})
	// Escape and a click outside close a dialog without a word.
	ui.Watch(func() bool { return m.question.Get() != nil }, func(open, was bool) {
		if was && !open && !m.agreed {
			m.undone.Update(func(n int) int { return n + 1 })
		}
	})
}

// palette finds a page, a chat, a person or a command.
func (m *Model) palette() {
	t := m.T
	p := m.finding
	p.Label, p.Placeholder, p.EmptyText = t.Search, t.Search, t.NoMatch
	type act func()
	acts := map[string]act{}
	items := ui.NewMemoFunc(func() []command.Item {
		clear(acts)
		var out []command.Item
		add := func(id, title, detail string, do act, key ...command.Shortcut) {
			it := command.Item{ID: id, Title: title, Detail: detail}
			if len(key) > 0 {
				it.Shortcut = key[0]
			}
			out, acts[id] = append(out, it), do
		}
		key := func(k ui.Key) command.Shortcut { return command.Shortcut{Mods: ui.Cmd, Key: k} }
		x := m.snap.Get()
		if x.Paused {
			add("pause", t.ResumeAll, "", m.Toggle, command.Shortcut{Mods: ui.Cmd | ui.Shift, Key: ui.KeyP})
		} else {
			add("pause", t.PauseAll, "", m.Toggle, command.Shortcut{Mods: ui.Cmd | ui.Shift, Key: ui.KeyP})
		}
		add("p1", t.Home, "", func() { m.Go(pageHome) }, key(ui.Key1))
		add("p2", t.Chats, "", func() { m.Go(pageChats) }, key(ui.Key2))
		add("p5", t.Sessions2, "", func() { m.Go(pageSessions) }, key(ui.Key3))
		add("p3", t.People, "", func() { m.Go(pagePeople) }, key(ui.Key4))
		if x.Mail != nil {
			add("p6", t.Mail, "", func() { m.Go(pageMail) }, key(ui.Key5))
		}
		add("p4", t.Settings, "", func() { m.Go(pageSettings) }, key(ui.KeyComma))
		for _, x := range m.past.Get().Items {
			add("session:"+x.ID, x.Name, x.Project, func() { m.Do(desk.Action{Do: desk.Open, ID: x.ID, Name: x.Name}) })
		}
		return out
	}, nil)
	command.Palette(p, items, func(id string) {
		if do := acts[id]; do != nil {
			do()
		}
	})
}
