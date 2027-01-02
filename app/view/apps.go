package view

import (
	"slices"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

var appsGuide = map[desk.App]string{
	desk.Lark: "https://github.com/leeguooooo/shikigami/blob/main/docs/oncall.md", desk.WeChat: "https://github.com/leeguooooo/shikigami/blob/main/docs/oncall.md",
	desk.DingTalk: "https://github.com/leeguooooo/shikigami/blob/main/docs/platforms.md", desk.Slack: "https://github.com/leeguooooo/shikigami/blob/main/docs/platforms.md",
	desk.Telegram: "https://github.com/leeguooooo/shikigami/blob/main/docs/platforms.md",
	desk.WhatsApp: "https://github.com/leeguooooo/shikigami/blob/main/docs/platforms.md",
}

// direct has what is said of the apps that cover direct chats only, and are not
// tried with a real account: while one is not connected, and behind its state.
func (m *Model) direct(app desk.App) (off, on string, ok bool) {
	switch t := m.T.Apps; app {
	case desk.DingTalk:
		return t.DingTalkOff, t.DingTalkOn, true
	case desk.Slack:
		return t.SlackOff, t.SlackOn, true
	case desk.Telegram:
		return t.TelegramOff, t.TelegramOn, true
	case desk.WhatsApp:
		return t.WhatsAppOff, t.WhatsAppOn, true
	}
	return "", "", false
}

// windowed are the apps that a window of this app connects: no command is
// needed for them.
var windowed = []desk.App{desk.Lark, desk.DingTalk, desk.Slack, desk.Telegram, desk.WhatsApp}

// noLark tells that Lark was never connected here.
func (m *Model) noLark() bool { return !m.linked(byLark) }

// works tells that there is something of a company to show: a chat app that is
// used for work, or what was noted of it already.
func (m *Model) works() bool {
	return m.fits(partWork) || len(m.web().Me) > 0 ||
		slices.ContainsFunc(m.web().People, func(k desk.Known) bool {
			return slices.ContainsFunc(k.Sides, func(x desk.Side) bool { return x.Circle == desk.Work && !x.Placed })
		})
}

// weChatWaits tells that its setting up began and nothing else is connected. A
// person approves the activation code, which can take a day.
func (m *Model) weChatWaits() bool {
	x := m.snap.Get()
	return x.NoApp() && slices.ContainsFunc(x.Apps, func(c desk.Connection) bool {
		return c.App == desk.WeChat && (c.State == "unclear" || c.State == "signin" || c.State == "ready")
	})
}

// appless tells that there is no chat app to learn from. Any one will do.
func (m *Model) appless() bool { return m.noLark() && len(m.learnApps()) == 0 }

// listed is the chat apps in the order of the user's language.
func (m *Model) listed(wecom bool) []desk.Connection {
	place := func(c desk.Connection) int {
		if c.App == desk.FrontBot { // below the user's own account
			c.App = desk.Telegram
		}
		if i := slices.Index(m.T.Apps.Order, c.App); i >= 0 {
			return i
		}
		return len(m.T.Apps.Order)
	}
	x := m.snap.Get()
	all := slices.Clone(x.Apps)
	if wecom && x.WeCom != nil {
		all = append(all, desk.Connection{App: desk.WeCom})
	}
	if wecom && x.Front != nil {
		all = append(all, desk.Connection{App: desk.FrontBot})
	}
	return slices.SortedStableFunc(slices.Values(all), func(a, b desk.Connection) int { return place(a) - place(b) })
}

// risk is what somebody has to know before they try WeChat. It is told when
// they ask for WeChat, since most of them will not.
type risk struct{ asked, known *ui.Signal[bool] }

func newRisk() *risk { return &risk{asked: ui.NewSignal(false), known: ui.NewSignal(false)} }

// askRisk tells it, and what has to be there first, under the row of WeChat, once somebody asked for that.
func (m *Model) askRisk(r *risk) {
	missing := func() bool {
		c := find(m.snap.Get().Apps, func(c desk.Connection) bool { return c.App == desk.WeChat })
		return c.State == "missing" && !c.Connected
	}
	ui.Show(func() bool { return r.asked.Get() && missing() }, func() {
		ui.Column().Style(s.Padding(0, 16, 14, 16), s.Gap(10)).Children(func() {
			hint(icons.Info, toneQuiet, m.T.First.Needs)
			hint(icons.CircleAlert, toneWait, m.T.First.Risk)
			ui.Row().Style(s.Padding(0, 4)).Children(func() { ui.Checkbox(r.known, m.T.First.RiskYes) })
		})
	})
}

// appRows are the chat apps. WeChat is installed only once the user said that
// they know the risk. WeCom has a page of its own, which the first use does not
// lead to.
func (m *Model) appRows(r *risk, wecom bool) {
	of := func() []desk.Connection { return m.listed(wecom) }
	ui.For(of, func(c desk.Connection) string { return string(c.App) }, func(c desk.Connection) {
		between(func() bool { l := of(); return len(l) == 0 || l[0].App == c.App })
		m.item("app "+string(c.App), func() {
			switch c.App {
			case desk.WeCom:
				m.wecomRow()
			case desk.FrontBot:
				m.frontRow()
			default:
				m.appRow(c.App, r, wecom)
			}
		})
		if c.App == desk.WeChat {
			m.askRisk(r)
			m.advice()
		}
	})
}

// appPlain is what the user calls it.
func (m *Model) appPlain(app desk.App) string { return m.T.Net.Apps[string(app)] }

// appName is the same, with a word for one that is new.
func (m *Model) appName(app desk.App) string {
	if app == desk.FrontBot {
		return m.T.Front.Bot + m.T.Apps.Beta
	}
	if _, _, ok := m.direct(app); ok {
		return m.T.Net.Apps[string(app)] + m.T.Apps.Beta
	}
	return m.T.Net.Apps[string(app)]
}

// appRow is one of them. With manage, in the settings, it can be left out of the
// people too.
func (m *Model) appRow(app desk.App, r *risk, manage bool) {
	t := m.T.Apps
	now := func() desk.Connection {
		return find(m.snap.Get().Apps, func(c desk.Connection) bool { return c.App == app })
	}
	about := func() string {
		c, x := now(), m.snap.Get()
		switch {
		case c.State == "skipped":
			return m.T.Stuck.Skipped
		case c.State == "unfit":
			return t.Unfit
		case app == desk.WeChat && c.State == "signin" && m.T.WxSteps.At[c.Step] != "":
			return m.T.WxSteps.At[c.Step]
		case app == desk.WeChat && c.State == "signin":
			return t.WeChatShut
		case c.Connected && c.State == "signin":
			return t.SignedOut // each has a button for it, no command is needed
		case c.Connected && c.State == "trouble":
			return c.How
		case c.Connected && (app == desk.Lark && x.All || app == desk.WeChat && x.WeChatAll):
			return t.OnAll
		case c.Connected:
			n := 0
			for _, k := range x.Chats {
				if k.App == app && k.State == desk.Covered {
					n++
				}
			}
			on := t.OnN(n)
			if n == 0 {
				on = t.On
			}
			if c.How != "" {
				return dotted(on, c.How)
			}
			if _, only, ok := m.direct(app); ok {
				return dotted(on, only)
			}
			return on
		case slices.Contains(windowed, app) && (c.State == "missing" || c.State == "signin"): // the button leads through it
			if off, _, ok := m.direct(app); ok {
				return off
			}
			return t.LarkOff
		case c.How != "" && (app != desk.Lark || c.State != "signin"): // the button signs in, no command is needed
			return c.How
		case app == desk.WeChat && c.State == "unclear":
			return t.WeChatUnset
		case app == desk.WeChat && c.State == "ready":
			return t.Almost
		case c.State == "unclear":
			return t.Unclear
		case app == desk.WeChat:
			return t.WeChatOff
		}
		if off, _, ok := m.direct(app); ok {
			return off
		}
		return t.LarkOff
	}
	do := func(v desk.Verb) func() { return func() { m.Do(desk.Action{Do: v, App: app}) } }
	ui.Row().Style(row, s.Gap(12)).Children(func() {
		ui.DynamicOn(func() string {
			if c := now(); c.Step == "held" {
				return "held"
			} else if c.Connected && (c.State == "trouble" || c.State == "signin") {
				return "trouble"
			} else if c.Connected {
				return "on"
			} else if c.State == "unfit" || c.State == "skipped" {
				return "unfit"
			}
			return ""
		}, func(k string) {
			switch k {
			case "held":
				glyph(icons.RefreshCw, toneWait, 32)
			case "unfit":
				glyph(icons.Info, toneQuiet, 32)
			case "trouble":
				glyph(icons.CircleAlert, toneWait, 32)
			case "on":
				glyph(icons.Check, toneGood, 32)
			default:
				glyph(icons.Plus, toneQuiet, 32)
			}
		})
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(m.appName(app)).Style(strong)
			ui.Text(about).Style(small)
			if manage {
				ui.Show(func() bool { return m.keptOut(app) == "off" }, func() { ui.Text(m.T.Hide.Why).Style(small) })
			}
		})
		if manage {
			m.keepOut(app)
		}
		ui.DynamicOn(func() string {
			c := now()
			if c.State == "unfit" {
				return "" // nothing to press helps
			}
			if c.Step == "held" {
				return "" // it goes on by itself
			}
			if c.Step == "code" && m.afar() { // that can be asked for anywhere
				return "apply"
			}
			if c.State == "skipped" {
				if m.afar() { // it was skipped on the Mac, and is taken back there
					return ""
				}
				return "unskip"
			}
			if slices.Contains(windowed, app) && c.State != "trouble" && c.State != "unclear" && !m.afar() {
				switch {
				case app == desk.Lark && !c.Connected && c.State == "ready":
					return "connect" // signed in already
				case (app == desk.DingTalk || app == desk.Lark) && c.State == "ready":
					return "" // its sign-in is that of dws or lark-cli, which is not ours to end
				case c.Connected && c.State != "signin":
					return "manage"
				case app == desk.DingTalk, app == desk.Lark && c.State == "signin":
					return "scan"
				}
				return "join"
			}
			if app == desk.WeChat && !m.afar() { // each of them leads on
				switch {
				case c.Step == "code":
					return "code"
				case c.Step == "renew", c.Step == "copy", c.Step == "finish", c.Step == "account", c.Step == "repair":
					return "setup"
				case weChatNeedsSetup(c.Step):
					return "wechatSetup"
				case c.Step == "scan":
					return "scanning"
				case c.State == "signin":
					return "open"
				case c.State == "missing":
					return "own"
				case c.State == "trouble", c.State == "unclear" && !c.Connected:
					return "setup"
				}
			}
			switch {
			case c.Connected && c.State != "signin" && c.State != "trouble":
				return ""
			case c.Connected && app == desk.Lark && c.State != "trouble":
				return "retry"
			case app == desk.Lark && c.State == "missing":
				return "install"
			case c.State == "missing" || c.State == "approval":
				return "see"
			case (app == desk.Lark || app == desk.DingTalk) && c.State == "signin":
				return "signin"
			case app == desk.Lark && c.State == "ready":
				return "connect"
			}
			return "again"
		}, func(k string) {
			label := m.T.Net.Apps[string(app)]
			switch k {
			case "unskip":
				button(m.T.Stuck.Unskip, nil, plain, do(desk.Unskip)).Label(m.T.Stuck.Unskip + " " + label)
			case "retry":
				button(t.SignIn, nil, primary, do(desk.Retry)).Label(t.SignIn + " " + label).Disabled(m.locked)
			case "see":
				button(t.See, icons.ExternalLink, plain, func() { openGuide(app) }).Label(t.See + " " + label)
			case "open":
				button(t.OpenWeChat, nil, primary, do(desk.Connect)).Disabled(m.locked)
			case "apply":
				button(m.T.WxSteps.Apply, icons.ExternalLink, plain, func() { openLink(weChatCode) })
			case "code":
				button(m.T.WxSteps.Apply, icons.ExternalLink, plain, func() { openLink(weChatCode) })
				button(t.SetUp, nil, primary, do(desk.Connect)).Label(t.SetUp + " " + label).Disabled(m.locked)
			case "scanning":
				button(m.T.WxSteps.Stuck, nil, plain, func() { m.Do(weChatSetupAction()) }).Disabled(m.locked)
				button(t.OpenWeChat, nil, primary, do(desk.Connect)).Disabled(m.locked)
			case "own":
				button(m.T.First.Install, nil, primary, func() {
					if !r.known.Peek() {
						r.asked.Set(true)
						return
					}
					do(desk.Connect)()
				}).Label(m.T.First.Install + " " + label).
					Disabled(func() bool { return m.locked.Get() || r.asked.Get() && !r.known.Get() })
			case "wechatSetup":
				button(t.SetUp, nil, primary, func() { m.Do(weChatSetupAction()) }).Label(t.SetUp + " " + label).Disabled(m.locked)
			case "setup":
				button(t.SetUp, nil, primary, do(desk.Connect)).Label(t.SetUp + " " + label).Disabled(m.locked)
			case "install": // from a phone it opens on the Mac
				button(m.T.First.Install, nil, primary, do(desk.Connect)).Label(m.T.First.Install + " " + label).Disabled(m.locked)
			case "signin":
				button(t.SignIn, nil, primary, do(desk.Connect)).Label(t.SignIn + " " + label).Disabled(m.locked)
			case "connect":
				button(t.Connect, nil, primary, do(desk.Connect)).Label(t.Connect + " " + label).Disabled(m.locked)
			case "join":
				button(t.Connect, nil, primary, func() { m.connect(app) }).Label(t.Connect + " " + label).Disabled(m.locked)
			case "scan":
				button(t.SignIn, nil, primary, func() { m.connect(app) }).Label(t.SignIn + " " + label).Disabled(m.locked)
			case "manage":
				button(t.Manage, nil, plain, func() { m.connect(app) }).Label(t.Manage + " " + label).Disabled(m.locked)
			case "again":
				button(t.Again, nil, plain, do(desk.Connect)).Label(t.Again + " " + label).Disabled(m.locked)
			}
		})
	})
}

// openGuide is replaced in tests.
var openGuide = func(app desk.App) { _ = mygo.Shell.OpenExternal(appsGuide[app]) }

// needsApp stands where the people would be while there is no chat app to read:
// the page is not empty, and nothing is broken.
func (m *Model) needsApp() {
	ui.Row().Style(card, s.Padding(16, 18), s.Gap(14), s.Align(s.Center), s.Wrap(true)).Children(func() {
		glyph(icons.MessagesSquare, toneAccent, 40)
		ui.Column().Style(s.Grow(1), s.Basis(300), s.MinWidth(0), s.Gap(2)).Children(func() {
			ui.Text(m.T.Apps.Who).Style(heading)
			ui.Text(m.T.Apps.WhoSub).Style(small)
		})
		if !m.narrow() { // it is connected on the Mac
			button(m.T.Apps.GoConnect, nil, plain, func() { m.toSetting(setLinks) })
		}
	})
}
