package view

import (
	"fmt"
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// home answers whether it works and whether anything waits, and holds the
// switches for everything.
func (m *Model) home() {
	m.column(m.T.Home, nil)
	m.sheet(func() {
		ui.Show(m.locked.Get, func() {
			ui.Row().Style(s.Padding(10, 14), s.Gap(10), s.Radius(10), s.Background(amberTint), s.NoShrink(true)).Children(func() {
				ui.Icon(icons.CircleAlert).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
				ui.Text(m.T.ReadOnlySub).Style(small, s.TextColor(s.Palette.Text), s.Grow(1), s.MinWidth(0))
			})
		})
		m.hero()
		m.twiceNote()
		m.behind()
		m.late()
		m.connectFirst()
		m.where(partNews, m.weChatNews)
		m.where(partFolder, m.folderCard)
		m.where(partNotices, m.noNotices)
		m.where(partAwake, m.offerAwake)
		m.where(partCount, m.counting)
		m.where(partRex, m.offerRex)
		m.where(partMeet, m.meet)
		m.where(partWaits, m.waitLine)
		m.forYou()
		if m.narrow() { // it has no page of dates
			m.where(partDays, m.dayList)
		}
		m.loosened()
		m.where(partLeave, m.away)
		m.handing()
		m.whenFree()
		m.board()
		m.where(partSwitches, m.switches)
		m.stuck()
		if m.narrow() {
			m.onlyThere()
		}
	})
}

func accounts(x desk.Snapshot, app desk.App) []desk.Seat {
	var out []desk.Seat
	for _, a := range x.Accounts {
		if a.App == app {
			out = append(out, a)
		}
	}
	return out
}

func (m *Model) switches() {
	t := m.T
	at := m.snap.Get
	section(t.Scope, func() {
		ui.Show(func() bool { return !m.noLark() }, func() {
			setting(t.AllLark, t.AllLarkSub, func() {
				m.toggle(t.AllLark, func() bool { return at().All }, m.pair(desk.CoverAll, desk.UncoverAll, desk.Lark))
			})
			line()
		})
		ui.Show(func() bool { return at().WeChatReady && len(accounts(at(), desk.WeChat)) == 0 }, func() {
			setting(t.AllWeChat, t.AllWeChatSub, func() {
				m.toggle(t.AllWeChat, func() bool { return at().WeChatAll }, m.pair(desk.CoverAll, desk.UncoverAll, desk.WeChat))
			})
			line()
		})
		// Two accounts are covered one by one.
		ui.DynamicOn(func() string {
			key := ""
			for _, a := range accounts(at(), desk.WeChat) {
				key += a.ID + "\n" + a.Name + "\n"
			}
			return key
		}, func(string) {
			for _, a := range accounts(ui.Untrack(at), desk.WeChat) {
				title := t.AllWeChat + " · " + a.Name
				setting(title, t.AllWeChatSub, func() {
					m.toggle(title, func() bool {
						i := slices.IndexFunc(at().Accounts, func(b desk.Seat) bool { return b.App == a.App && b.ID == a.ID })
						return i >= 0 && at().Accounts[i].All
					}, func(on bool) {
						do := desk.UncoverAll
						if on {
							do = desk.CoverAll
						}
						m.Do(desk.Action{Do: do, ID: a.ID, App: a.App})
					})
				})
				line()
			}
		})
		ui.Show(func() bool { x := at().Douyin; return x != nil && !m.narrow() && len(x.Accounts) > 0 }, func() {
			setting(t.Douyin.Name, m.siteCovers, func() {
				button(t.Douyin.See, nil, plain, func() { m.Go(pageDouyin) })
			})
			line()
		})
		ui.Show(func() bool { return m.linked(anyChat) }, func() {
			setting(t.TrialMode, t.TrialModeSub, func() {
				m.toggle(t.TrialMode, func() bool { return at().Trial }, m.pair(desk.StartTry, desk.GoLive, desk.Lark))
			})
			line()
		})
		ui.Show(func() bool { return m.linked(anyChat) }, func() {
			setting(t.SomeChats, func() string { return t.LookingAfter(m.covered()) }, func() {
				button(t.CoverChat, nil, plain, m.toAll)
			})
		}, seamless)
	})
}

func (m *Model) hero() {
	t := m.T
	ui.Row().Style(s.Gap(16), s.Padding(8, 4), s.NoShrink(true), s.Wrap(onPhone)).Children(func() {
		m.face(52)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(2)).Children(func() {
			ui.Text(func() string { return m.mood().title }).Style(display)
			ui.Text(func() string {
				x := m.snap.Get()
				sub := m.mood().sub
				if x.Paused || m.trouble() != nil {
					return sub
				}
				if x.Checked.IsZero() || !m.linked(anything) {
					return sub
				}
				return sub + " · " + t.Checked(m.ago(x.Checked)())
			}).Style(normal, s.TextColor(s.Palette.TextMuted))
		})
		ui.DynamicOn(func() string {
			x := m.snap.Get()
			if bad := m.trouble(); bad != nil {
				if bad.fix == "" {
					return ""
				}
				return "broken"
			}
			if m.standby() && len(m.root().others.Get()) > 0 {
				return "standby"
			}
			switch {
			case x.Paused:
				return "paused"
			case x.Trial:
				return "trial"
			case !x.All && len(x.Chats) == 0:
				return ""
			}
			return "on"
		}, func(k string) {
			switch k {
			case "":
			case "standby":
				m.takeOver()
			case "paused":
				button(t.ResumeAll, icons.Play, primary, m.Toggle).Disabled(m.locked)
			case "trial", "on":
				button(t.PauseAll, icons.Pause, plain, m.Toggle).Disabled(m.locked)
			default:
				m.mends(func() {})
			}
		})
	})
}

// due is the requests that wait for the user now, without those put off, left
// undone or put to somebody else, and without those that have no hurry.
func due(asks []desk.Ask) []desk.Ask {
	return slices.DeleteFunc(slices.Clone(asks), func(a desk.Ask) bool { return a.Left || a.Calm || a.WaitsFor != "" || !a.Later.IsZero() })
}

// forYou is the requests of the sessions, a line each. Agreeing shows the
// whole request first.
func (m *Model) forYou() {
	t := m.T
	of := func() []desk.Ask {
		return slices.DeleteFunc(slices.Clone(m.snap.Get().Asks), func(a desk.Ask) bool { return a.Calm && a.Question == "" })
	}
	stopped := func() []desk.Halted { return m.snap.Get().Blocked }
	awaits := func() []desk.Halted { return m.snap.Get().Awaits }
	held := func() bool { return !m.snap.Get().Held.IsZero() }
	some := func() bool { return held() || len(of())+len(stopped())+len(awaits())+len(m.snap.Get().Runs) > 0 }
	ui.Show(func() bool { return some() || m.fits(partCalm) }, func() {
		section(t.ForYou, func() {
			ui.Show(held, func() {
				m.allowOnCall()
				ui.Show(func() bool { return len(of())+len(stopped())+len(awaits()) > 0 }, func() { line() })
			})
			ui.For(stopped, func(b desk.Halted) string { return b.ID + b.Name + b.Text }, func(b desk.Halted) {
				between(func() bool { l := stopped(); return len(l) == 0 || l[0].ID == b.ID })
				m.halted(b)
			})
			ui.For(awaits, func(b desk.Halted) string { return b.ID + b.Name + b.Text }, func(b desk.Halted) {
				between(func() bool { l := awaits(); return len(stopped()) == 0 && (len(l) == 0 || l[0].ID == b.ID) })
				m.awaiting(b)
			})
			ui.For(of, func(a desk.Ask) string {
				return fmt.Sprint(a.ID, a.Later.Unix(), a.CanLater, a.WaitsFor, a.Took, a.Making, a.CodeText, a.CodeTill.Unix())
			}, func(a desk.Ask) {
				between(func() bool { l := of(); return len(stopped())+len(awaits()) == 0 && (len(l) == 0 || l[0].ID == a.ID) })
				if a.Question != "" {
					m.decision(a)
					return
				}
				m.ask(a)
				if a.Who != "" && !m.narrow() {
					m.writtenBy(a)
				}
			})
			ui.Show(func() bool { return !held() && len(of())+len(stopped())+len(awaits()) == 0 }, func() {
				ui.Row().Style(row).Children(func() {
					glyph(icons.Check, toneGood, 32)
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Text(t.NothingWaits).Style(strong)
						ui.Text(t.NothingWaitsSub).Style(small)
					})
				})
			})
			ui.For(func() []desk.PluginRun { return m.snap.Get().Runs }, func(r desk.PluginRun) desk.PluginRun { return r }, func(r desk.PluginRun) {
				line()
				m.outcome(r)
			})
		})
	})
}

// outcome is what became of a plugin run, where the user agreed to it.
func (m *Model) outcome(r desk.PluginRun) {
	icon, look := icons.SquareTerminal, toneAccent
	switch r.State {
	case "completed":
		icon, look = icons.Check, toneGood
	case "failed":
		icon, look = icons.CircleAlert, toneBad
	case "unknown":
		icon, look = icons.CircleAlert, toneWait
	}
	ui.Row().Style(row).Children(func() {
		glyph(icon, look, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(r.Plugin+" · "+r.Title).Style(strong, oneLine)
			ago := m.ago(r.At)
			ui.Text(func() string { return dotted(m.T.Runs[r.State], ago()) }).Style(small)
		})
	})
}

// whenFree is the questions without hurry. The user writes to as many as they
// like and sends all at once; what is empty stays.
func (m *Model) whenFree() {
	t := m.T.Calm
	of := func() []desk.Ask {
		return slices.DeleteFunc(slices.Clone(m.snap.Get().Asks), func(a desk.Ask) bool { return !a.Calm || a.Question != "" })
	}
	written := func() (out []desk.Action) {
		for _, a := range of() {
			if x := strings.TrimSpace(m.answer(a.ID).Get()); x != "" {
				out = append(out, desk.Action{Do: desk.Reply, ID: a.ID, Name: a.From, Text: x})
			}
		}
		return out
	}
	ui.Show(func() bool { return len(of()) > 0 }, func() {
		section(t.Title, func() {
			ui.For(of, func(a desk.Ask) string { return a.ID }, func(a desk.Ask) {
				between(func() bool { l := of(); return len(l) == 0 || l[0].ID == a.ID })
				draft := m.answer(a.ID)
				ui.Column().Style(s.Padding(12, 16), s.Gap(6)).Children(func() {
					ui.Row().Style(s.Gap(6)).Children(func() {
						ui.Text(a.From).Style(small, oneLine)
						ui.Text(m.ago(a.At)).Style(small, s.NoWrap(true), s.NoShrink(true), s.Grow(1))
						if a.CanOpen && m.sessionOpens() {
							iconButton(icons.SquareTerminal, m.T.OpenSession, func() { m.Do(desk.Action{Do: desk.OpenSession, ID: a.ID}) })
						}
					})
					ui.Text(a.Text).Style(normal).Selectable()
					ui.TextArea(draft).Lines(1, 5).Placeholder(t.Write).Label(t.Write+" "+a.From).
						Style(s.Width(s.Fill), s.MinHeight(0), s.FontSize(13), s.Margin(2, 0, 0, 0))
				})
			})
			line()
			ui.Row().Style(row).Children(func() {
				ui.Text(t.Sub).Style(small, s.Grow(1), s.MinWidth(0))
				button(func() string { return t.Send(len(written())) }, icons.Send, primary, func() {
					for _, a := range ui.Untrack(written) {
						m.Do(a)
					}
				}).Disabled(func() bool { return m.locked.Get() || len(written()) == 0 })
			})
		})
	})
}

// answer is what the user is writing to a question without hurry. It stays when
// they look at another page.
func (m *Model) answer(id string) *ui.Signal[string] {
	if m.answers == nil {
		m.answers = map[string]*ui.Signal[string]{}
	}
	if m.answers[id] == nil {
		m.answers[id] = ui.NewSignal("")
	}
	return m.answers[id]
}

func (m *Model) ask(a desk.Ask) {
	t := m.T
	icon, title := icons.SquareTerminal, t.WantsTo(a.From)
	if a.To != "" {
		icon, title = icons.Send, t.WantsToSend(a.From, a.To)
	}
	if a.Site.Host != "" {
		icon, title = icons.Globe, t.SignIn.Wants(a.From, a.Site.Host)
	}
	first, _, _ := strings.Cut(a.Text, "\n")
	if a.Site.Host != "" { // the first line says what the title does
		first = dotted(a.Site.Project, a.Site.Name)
	}
	if !a.Later.IsZero() {
		first = t.AsksAgain(a.Later) + " · " + first
	}
	if a.WaitsFor != "" {
		first = t.WaitsFor(a.WaitsFor) + " · " + first
	}
	answers := func() {
		if a.CanLater {
			iconButton(icons.Clock, t.AskTomorrow, func() { m.Do(desk.Action{Do: desk.Later, ID: a.ID}) }).Disabled(m.locked)
		}
		button(t.Refuse, nil, plain, func() { m.Do(desk.Action{Do: desk.Refuse, ID: a.ID}) }).Disabled(m.locked)
		if a.Site.Host != "" {
			m.signInButton(a)
			return
		}
		button(t.AgreeDots, nil, primary, func() {
			if m.weighty(a) {
				m.agreeHere(a.ID, false)
				return
			}
			m.Do(desk.Action{Do: desk.Agree, ID: a.ID, Name: a.From})
		}).Disabled(m.locked)
	}
	if onPhone {
		ui.Column().Style(s.Padding(14, 16), s.Gap(6)).Children(func() {
			ui.Text(title).Style(strong)
			ui.Text(first).Style(small, s.MaxLines(3))
			ui.Row().Style(s.Gap(8), s.Margin(6, 0, 0, 0)).Children(func() {
				ui.Text(m.ago(a.At)).Style(small, s.NoWrap(true), s.Grow(1))
				answers()
			})
			if a.Sealable && m.seals() != nil {
				m.sealOffer()
			}
		})
		return
	}
	ui.Row().Style(row).Children(func() {
		if a.To != "" {
			m.addressee(a.Who, a.Chat, a.To, 32)
		} else {
			glyph(icon, toneWait, 32)
		}
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Row().Style(s.Gap(6)).Children(func() {
				ui.Text(title).Style(strong, oneLine)
				m.goneMark(a.Who)
				ui.Text(m.ago(a.At)).Style(small, s.NoWrap(true), s.NoShrink(true))
			})
			ui.Text(first).Style(small, oneLine)
		})
		if a.CanOpen && m.sessionOpens() {
			iconButton(icons.SquareTerminal, t.OpenSession, func() { m.Do(desk.Action{Do: desk.OpenSession, ID: a.ID}) })
		}
		answers()
	})
	if m.canShare(a) { // below, as a narrow window has no room beside them
		ui.Row().Style(s.Justify(s.End), s.Padding(0, 16, 12, 16)).Children(func() {
			button(t.Same.Give, nil, plain, func() { m.shareThis(a) }).Disabled(m.locked)
		})
	}
}

// stuck is the chats that stopped by themselves.
func (m *Model) stuck() {
	t := m.T
	of := func() []desk.Chat {
		var out []desk.Chat
		for _, c := range m.snap.Get().Chats {
			if c.State == desk.Stuck {
				out = append(out, c)
			}
		}
		return out
	}
	ui.Show(func() bool { return len(of()) > 0 }, func() {
		section(t.Look, func() {
			ui.For(of, func(c desk.Chat) string { return c.ID }, func(c desk.Chat) {
				between(func() bool { l := of(); return len(l) == 0 || l[0].ID == c.ID })
				ui.Row().Style(row).Children(func() {
					m.likeness(c, 32)
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Row().Style(s.Gap(6)).Children(func() {
							ui.Text(c.Name).Style(strong, oneLine)
							m.goneMark(c.Who)
						})
						ui.Row().Style(s.Gap(5)).Children(func() {
							ui.Icon(icons.CircleAlert).Style(s.Width(13), s.Height(13), s.TextColor(amber))
							ui.Text(func() string { return dotted(m.ai(t.Reasons[c.Reason]), m.ago(c.Last)()) }).Style(small, oneLine)
						})
					})
					m.fix(c, plain)
				})
			})
		})
	})
}

// fix is the one thing that helps a chat that stopped.
func (m *Model) fix(c desk.Chat, k look) {
	if c.Reason == desk.ReasonOffline {
		button(m.T.Reopen, icons.RotateCcw, k, func() { m.Do(desk.Action{Do: desk.Reopen, ID: c.ID, App: c.App, Name: c.Name}) }).Disabled(m.locked)
	} else if !m.chatOpens(c.App) { // the Mac cannot show the chat here
		button(m.T.Resume, nil, k, m.about(c, desk.Cover)).Disabled(m.locked)
	} else {
		button(m.T.OpenChat[c.App], icons.ExternalLink, k, func() { m.Do(desk.Action{Do: desk.OpenChat, ID: c.ID, App: c.App}) })
	}
}
