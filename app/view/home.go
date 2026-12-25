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
	column(m.T.Home, nil)
	sheet(func() {
		ui.Show(m.locked.Get, func() {
			ui.Row().Style(s.Padding(10, 14), s.Gap(10), s.Radius(10), s.Background(amberTint), s.NoShrink(true)).Children(func() {
				ui.Icon(icons.CircleAlert).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
				ui.Text(m.T.ReadOnlySub).Style(small, s.TextColor(s.Palette.Text), s.Grow(1), s.MinWidth(0))
			})
		})
		m.hero()
		m.forYou()
		m.switches()
		m.stuck()
	})
}

func (m *Model) switches() {
	t := m.T
	at := m.snap.Get
	section(t.Scope, func() {
		setting(t.AllLark, t.AllLarkSub, func() {
			m.toggle(t.AllLark, func() bool { return at().All }, m.pair(desk.CoverAll, desk.UncoverAll, desk.Lark))
		})
		ui.Show(func() bool { return at().WeChatReady }, func() {
			line()
			setting(t.AllWeChat, t.AllWeChatSub, func() {
				m.toggle(t.AllWeChat, func() bool { return at().WeChatAll }, m.pair(desk.CoverAll, desk.UncoverAll, desk.WeChat))
			})
		})
		line()
		setting(t.TrialMode, t.TrialModeSub, func() {
			m.toggle(t.TrialMode, func() bool { return at().Trial }, m.pair(desk.StartTry, desk.GoLive, desk.Lark))
		})
		line()
		setting(t.SomeChats, func() string { return t.LookingAfter(m.covered()) }, func() {
			button(t.CoverChat, nil, plain, func() { m.Go(pageChats) })
		})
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
				if x.Fault != desk.NoFault || x.Paused {
					return sub
				}
				if x.Checked.IsZero() {
					return sub
				}
				return sub + " · " + t.Checked(m.ago(x.Checked)())
			}).Style(normal, s.TextColor(s.Palette.TextMuted))
		})
		ui.DynamicOn(func() string {
			x := m.snap.Get()
			switch {
			case x.Fault != desk.NoFault:
				return "fault:" + string(x.Fault)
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
			case "paused":
				button(t.ResumeAll, icons.Play, primary, m.Toggle).Disabled(m.locked)
			case "trial", "on":
				button(t.PauseAll, icons.Pause, plain, m.Toggle).Disabled(m.locked)
			default:
				button(t.FaultFix[desk.Fault(k[len("fault:"):])], nil, primary, func() { m.Do(desk.Action{Do: desk.Retry}) }).Disabled(m.locked)
			}
		})
	})
}

// due is the requests that wait for the user now, without those put off, left
// undone or put to somebody else.
func due(asks []desk.Ask) []desk.Ask {
	return slices.DeleteFunc(slices.Clone(asks), func(a desk.Ask) bool { return a.Left || a.WaitsFor != "" || !a.Later.IsZero() })
}

// forYou is the requests of the sessions, a line each. Agreeing shows the
// whole request first.
func (m *Model) forYou() {
	t := m.T
	of := func() []desk.Ask { return m.snap.Get().Asks }
	section(t.ForYou, func() {
		ui.For(of, func(a desk.Ask) string { return fmt.Sprint(a.ID, a.Later.Unix(), a.CanLater, a.WaitsFor) }, func(a desk.Ask) {
			between(func() bool { l := of(); return len(l) == 0 || l[0].ID == a.ID })
			m.ask(a)
		})
		ui.Show(func() bool { return len(of()) == 0 }, func() {
			ui.Row().Style(row).Children(func() {
				glyph(icons.Check, toneGood, 32)
				ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
					ui.Text(t.NothingWaits).Style(strong)
					ui.Text(t.NothingWaitsSub).Style(small)
				})
			})
		})
	})
}

func (m *Model) ask(a desk.Ask) {
	t := m.T
	icon, title := icons.SquareTerminal, t.WantsTo(a.From)
	if a.To != "" {
		icon, title = icons.Send, t.WantsToSend(a.From, a.To)
	}
	first, _, _ := strings.Cut(a.Text, "\n")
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
		button(t.AgreeDots, nil, primary, func() { m.Do(desk.Action{Do: desk.Agree, ID: a.ID, Name: a.From}) }).Disabled(m.locked)
	}
	if onPhone {
		ui.Column().Style(s.Padding(14, 16), s.Gap(6)).Children(func() {
			ui.Text(title).Style(strong)
			ui.Text(first).Style(small, s.MaxLines(3))
			ui.Row().Style(s.Gap(8), s.Margin(6, 0, 0, 0)).Children(func() {
				ui.Text(m.ago(a.At)).Style(small, s.NoWrap(true), s.Grow(1))
				answers()
			})
		})
		return
	}
	ui.Row().Style(row).Children(func() {
		glyph(icon, toneWait, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Row().Style(s.Gap(6)).Children(func() {
				ui.Text(title).Style(strong, oneLine)
				ui.Text(m.ago(a.At)).Style(small, s.NoWrap(true), s.NoShrink(true))
			})
			ui.Text(first).Style(small, oneLine)
		})
		if a.CanOpen {
			iconButton(icons.SquareTerminal, t.OpenSession, func() { m.Do(desk.Action{Do: desk.OpenSession, ID: a.ID}) })
		}
		answers()
	})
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
					face(c.Name, c.Scope == desk.Group, 32)
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Text(c.Name).Style(strong, oneLine)
						ui.Row().Style(s.Gap(5)).Children(func() {
							ui.Icon(icons.CircleAlert).Style(s.Width(13), s.Height(13), s.TextColor(amber))
							ui.Text(func() string { return dotted(t.Reasons[c.Reason], m.ago(c.Last)()) }).Style(small, oneLine)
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
	} else if onPhone { // the Mac cannot show the chat here
		button(m.T.Resume, nil, k, m.about(c, desk.Cover)).Disabled(m.locked)
	} else {
		button(m.T.OpenChat[c.App], icons.ExternalLink, k, func() { m.Do(desk.Action{Do: desk.OpenChat, ID: c.ID, App: c.App}) })
	}
}
