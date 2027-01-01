package view

import (
	"cmp"
	"fmt"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/command"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/pair"
)

const (
	barHeight    = 52
	sidebarWidth = 213 // and the line beside it
)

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
	ui.DynamicOn(m.spoken.Get, func(string) {
		type seen struct {
			id    string
			whole bool
		}
		ui.DynamicOn(func() seen {
			id := m.showing.Get()
			o := find(m.others.Get(), func(o pair.Other) bool { return o.ID == id })
			return seen{id, o.Scope >= pair.Everything}
		}, func(x seen) { m.looked(x.id).window(vibrant) })
		m.dialogs()
	})
}

// dialogs are those of this Mac. They show whichever is looked at: the menus
// open them too.
func (m *Model) dialogs() {
	m.asking()
	m.shareDialog()
	m.signInDialog()
	m.sealAsking()
	m.choosing()
	m.swap()
	m.packed()
	m.rexDialog()
	m.bridgeDialog()
	m.pairing()
	m.macDialogs()
	m.letDialog()
	m.stepDialog()
	m.letterDialog()
	m.countDialog()
	m.newsDialog()
	m.supportDialog()
	m.leaveDialog()
	m.absentDialog()
	m.tuneDialog()
	m.palette()
}

func (m *Model) window(vibrant ui.Reader[bool]) {
	m.backKeys()
	ui.Row().Style(s.Width(s.Fill), s.Height(s.Fill), s.Align(s.Stretch)).Children(func() {
		m.sidebar(vibrant)
		rule()
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Background(pageColor)).Children(func() {
			m.lookingAt()
			ui.DynamicOn(m.phase.Get, func(p phase) {
				switch p {
				case loading:
					m.skeleton()
				case failed:
					// Going back to a session needs nobody to be on call.
					ui.DynamicOn(func() bool {
						return m.fault.Get() == desk.NotSetUp && m.page.Get() == pageChats && m.spot.Get() != spotAll
					}, func(only bool) {
						if only {
							m.chats()
							return
						}
						ui.Box().Style(s.Height(barHeight), s.NoShrink(true)).DragWindow()
						ui.DynamicOn(m.fault.Get, func(why desk.Fault) {
							if m.host != nil {
								m.unreachable(why)
								return
							}
							if !m.afar() && (why == desk.Missing || why == desk.NotSetUp) {
								m.welcome(why)
								return
							}
							if why == desk.Silent && !m.afar() && m.Checkup != nil {
								m.unanswered()
								return
							}
							m.failure(why)
						})
					})
				default:
					ui.DynamicOn(m.page.Get, func(page string) {
						switch page {
						case pageDaily:
							m.daily()
						case pageAssist:
							m.assist()
						case pageChats:
							m.chats()
						case pageMail:
							m.mail()
						case pageDouyin:
							m.douyin()
						case pageWeCom:
							m.wecom()
						case pageFront:
							m.front()
						case pagePeople:
							m.people()
						case pageTodos:
							m.todo()
						case pageMemory:
							m.remembered()
						case pageDates:
							m.planned()
						case pageHandover:
							m.handover()
						case pageTools:
							m.tools()
						case pageSettings:
							m.settings()
						default:
							ui.DynamicOn(func() string { return m.snap.Get().First }, func(at string) {
								if at == "" || m.host != nil {
									m.home()
									return
								}
								ui.Box().Style(s.Height(barHeight), s.NoShrink(true)).DragWindow()
								m.firstUse(at)
							})
						}
					})
				}
			})
		})
	})
	if m.host != nil {
		m.asking()
		m.leaveDialog()
		m.stepDialog()
		m.choosing()
		m.swap()
		m.rexDialog()
		m.absentDialog()
		m.tuneDialog()
	}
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
	ui.Column().Style(s.Width(sidebarWidth-1), s.NoShrink(true), s.Dynamic(func() s.Attr {
		if vibrant.Get() {
			return s.Background(sideColor)
		}
		return s.Background(s.Palette.Surface)
	})).Children(func() {
		ui.Box().Style(s.Height(barHeight), s.NoShrink(true)).DragWindow()
		m.switcher()
		ui.Sidebar(m.page, func() {
			all := m.places()
			for i, p := range all {
				if i > 0 && p.Group != all[i-1].Group {
					// No line where nothing of the group shows.
					ui.Show(func() bool {
						for _, q := range all {
							if q.Group == p.Group && q.shows() {
								return true
							}
						}
						return false
					}, parting)
				}
				if p.ID == pageSessions { // it is part of the page of chats
					continue
				}
				ui.Show(p.shows, func() {
					item := ui.SidebarItem(p.ID, p.Icon, p.Label)
					item.OnClick(func() { m.Visit(p.ID) }) // once more on it leads back to its beginning
					if p.ID != pageHome {
						return
					}
					item.Children(func() {
						ui.Show(func() bool { return m.phase.Get() == ready && m.waiting() > 0 }, func() {
							ui.Badge(func() string { return fmt.Sprint(m.waiting()) }).
								Style(s.Background(s.LightDark(s.Hex("#d0453e"), s.Hex("#d0453e"))), s.TextColor(s.RGB(255, 255, 255)), s.FontWeight(s.Semibold))
						})
					})
				})
			}
		}).Label(t.AppName).Style(s.Grow(1), s.Padding(4, 10), s.Background(s.Transparent))
		m.root().newer()
		m.status()
		ui.Row().Style(s.Padding(0, 10, 10, 10), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			m.root().tongue()
			ui.Spacer()
			m.root().helpButton()
		})
	})
}

// status is how things are and the switch for all of it, on every page.
func (m *Model) status() {
	ui.Show(func() bool { return m.phase.Get() == ready }, func() {
		ui.Row().Style(s.Margin(10), s.Padding(8, 8, 8, 12), s.Gap(10), s.Radius(10), s.Background(quiet), s.NoShrink(true)).Children(func() {
			ui.Box().Style(s.Width(8), s.Height(8), s.Radius(4), s.NoShrink(true), s.Background(func() s.Color { return m.mood().tone.ink }))
			ui.Text(func() string { return m.mood().title }).Style(strong, oneLine, s.Grow(1))
			ui.DynamicOn(func() string {
				switch {
				case m.snap.Get().Paused:
					return "paused"
				case m.standby() && len(m.root().others.Get()) > 0: // another Mac may be the one
					return ""
				case !m.linked(anything):
					return ""
				}
				return "on"
			}, func(is string) {
				switch is {
				case "paused":
					iconButton(icons.Play, m.T.ResumeAll, m.Toggle).Disabled(m.locked)
				case "on":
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

// standby: nothing is looked after here.
func (m *Model) standby() bool {
	x := m.snap.Get()
	return !x.Paused && !x.Trial && !x.All && !x.WeChatAll && m.covered() == 0
}

// mood is the state of everything in one line, the worst first.
func (m *Model) mood() mood {
	x, t := m.snap.Get(), m.T
	if bad := m.trouble(); bad != nil {
		return mood{bad.title, bad.sub, toneBad, icons.Unplug}
	}
	switch {
	case x.Paused:
		return mood{t.PausedAll, t.PausedSub, toneWait, icons.Pause}
	case x.Trial:
		return mood{t.Trying, t.TryingSub, toneAccent, icons.PencilLine}
	case m.standby():
		sub := t.StandbySub
		if name := m.elseOnDuty(); name != "" {
			sub = t.Macs.Else(name)
		}
		return mood{t.Standby, sub, toneQuiet, nil}
	case x.All:
		return mood{t.OnDuty, t.LookingAfterAll, toneGood, nil}
	}
	return mood{t.OnDuty, t.LookingAfter(m.covered()), toneGood, nil}
}

// besideButtons keeps the end of a row at the top of the window clear of the
// buttons that Windows has there. The row, whose padding this is, ends `gap`
// before the edge of the window, and has `left` and `right` anyway.
func besideButtons(left, right float32, gap func() float32) s.Attr {
	bar := ui.Current().TitleBar()
	return s.Dynamic(func() s.Attr { return s.Padding(0, right+max(0, bar.Get().Right-right-gap()), 0, left) })
}

// column is the top of a page, in the place of a title bar, in line with the
// sheet below it.
func (m *Model) column(title string, end func()) { m.below(title, nil, end) }

// below is the top of a page that may have been reached from another one of its
// own, where up leads when nothing else led here; nil for none.
func (m *Model) below(title string, up, end func()) {
	if onPhone {
		ui.Show(func() bool { return up != nil || m.from() != "" }, func() {
			ui.Row().Style(s.Padding(8, 16, 0, 20), s.NoShrink(true)).Children(func() { m.backButton(up) })
		})
		ui.Row().Style(s.Padding(12, 16, 8, 20), s.Gap(8), s.NoShrink(true)).Children(func() {
			ui.Text(title).Style(s.FontSize(30), s.FontWeight(s.Bold), s.LineHeight(1.3), s.NoWrap(true), s.Grow(1))
			if end != nil {
				end()
			}
		})
		return
	}
	top := ui.Column().DragWindow().Style(s.Height(barHeight), s.NoShrink(true))
	size := top.Size()
	top.Children(func() {
		ui.Row().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Height(barHeight), s.Gap(8),
			besideButtons(28, 24, func() float32 { return max(0, size.Get().Width-808) / 2 })).Children(func() {
			m.backButton(up)
			ui.Text(title).Style(heading, s.NoWrap(true))
			ui.Spacer()
			if end != nil {
				end()
			}
		})
	})
}

// sheet is a page that scrolls, its content no wider than reads well.
func (m *Model) sheet(fn func()) {
	ui.ScrollView().TrackScroll(m.scrolled("page")).Style(s.Grow(1), s.MinHeight(0)).Children(func() {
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
	m.column("", nil)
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
		if gives := q.Action.Do == desk.GiveChat || q.Action.Do == desk.GiveThing; gives && q.Why == "cover" {
			w = m.T.Ask[desk.Cover]
		} else if gives {
			w = m.T.Talks.Life
		}
		if w.Title == nil {
			return
		}
		title := w.Title(q.Action.Name)
		if q.Action.Do == desk.LearnAll || q.Action.Do == desk.ForgetAll {
			title = w.Title(m.T.Net.Apps[string(cmp.Or(q.Action.App, desk.WeChat))])
		}
		width := float32(440)
		if onPhone {
			width = 340
		}
		panel.Label(title).Style(s.Width(width), s.Padding(24), s.Gap(8), s.Radius(14))
		ui.Text(title).Style(s.FontSize(16), s.FontWeight(s.Semibold), s.LineHeight(1.45))
		about := w.Body(q.Action.App)
		if q.Action.Do == desk.Learn && ui.Untrack(m.noLark) {
			about = m.T.Net.LearnHere
		}
		if (q.Action.Do == desk.Cover || q.Action.Do == desk.CoverAll) && ui.Untrack(m.snap.Get).Trial {
			about = m.T.First.AskTrial
		}
		if q.Action.Do == desk.Cover && q.Action.App == desk.WeChat {
			if q.Action.Scope == desk.Group {
				about += m.T.Space + m.T.First.WeChatGroup
			}
			about += m.T.Space + m.T.First.WeChatLimits
		}
		if q.Action.Do == desk.Close {
			about = m.T.CloseWhy(q.Why, q.Detail) + m.T.Space + about
		}
		ui.Text(about).Style(normal, s.TextColor(s.Palette.TextMuted))
		var pick *ui.Signal[picked]
		if takes(q.Action.Do) && ui.Untrack(m.snap.Get).AI != nil {
			pick = m.newPick()
			m.chooser(pick)
		}
		if q.Detail != "" && q.Action.Do != desk.Close {
			ui.ScrollView().Style(s.MaxHeight(260), s.Margin(8, 0, 0, 0), s.Padding(12, 14), s.Radius(10), s.Background(quiet)).Children(func() {
				ui.Text(q.Detail).Style(normal).Selectable()
			})
		}
		ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(12, 0, 0, 0)).Children(func() {
			no := button(m.T.Cancel, nil, plain, m.dismiss)
			if q.Why == "life" {
				button(m.T.Talks.Apart, nil, plain, func() {
					m.dismiss()
					m.giving(desk.Action{Do: q.Action.Do, ID: q.Action.ID, App: q.Action.App, Name: q.Action.Name, Text: desk.NewHand}, carried{do: q.Action.Do, id: q.Action.ID, app: q.Action.App, name: q.Action.Name}, desk.NewHand)
				})
			}
			yes := button(w.Yes, nil, primary, func() {
				if pick == nil {
					m.confirm(q)
					return
				}
				m.use(pick.Peek(), func() { m.confirm(q) })
			}).Disabled(func() bool { return m.sending.Get() || pick != nil && pick.Get().id == "" })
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
		for _, p := range m.places() {
			switch {
			case !p.there():
			case p.Key != 0 && p.shows(): // the key is the one of the menu
				add("page:"+p.ID, p.Label, "", func() { m.Visit(p.ID) }, key(p.Key))
			default:
				add("page:"+p.ID, p.Label, "", func() { m.Visit(p.ID) })
			}
		}
		if label, do := m.LeaveItem(); label != "" {
			add("leave", t.Leaves.Title, t.Dates.Title, do)
		}
		if m.hasRules() {
			add("rules", t.InForce.Title, "", func() { m.showRules("") })
			for i, r := range m.inForce() {
				if r.from != "default" {
					add("rule:"+itoa(i), r.title, dotted(r.name, r.origin), r.open)
				}
			}
		}
		for _, x := range m.Tongues() {
			add("language:"+x.Tag, x.Name, t.Tongue(), func() { m.SetLanguage(x.Tag) })
		}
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
