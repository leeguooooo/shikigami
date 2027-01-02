package view

import (
	"context"
	"log"
	"slices"
	"strings"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// Place is a page as the sidebar, the menus and the search show it: the same
// name, picture, key and order everywhere.
type Place struct {
	ID, Label string
	Icon      *ui.SVG
	// Key goes with Command, 0 for none.
	Key ui.Key
	// Group: a line parts the pages of one from the next.
	Group int

	// there tells that the page can be found by search, and shows that it has a
	// place in the sidebar too. fit.go says which goes with what is connected.
	there, shows func() bool
}

func (m *Model) places() []Place {
	t := m.T
	// An older shikigami does not have every page.
	always := func(desk.Snapshot) bool { return true }
	mail := func(x desk.Snapshot) bool { return x.Mail != nil }
	dates := func(x desk.Snapshot) bool { return x.Dates != nil || x.Absent != nil || x.Follow != nil }
	talks := func(x desk.Snapshot) bool { return x.Talk != nil }
	todos := func(x desk.Snapshot) bool { return x.Todos != nil }
	tools := func(x desk.Snapshot) bool { return x.Tools != nil }
	remembers := func(desk.Snapshot) bool { return m.remembers() }
	place := func(id, label string, icon *ui.SVG, key ui.Key, group int, has func(desk.Snapshot) bool) Place {
		return Place{id, label, icon, key, group,
			func() bool { return has(m.snap.Get()) && m.fits(id) }, func() bool { return has(m.snap.Get()) && m.placed(id) }}
	}
	all := []Place{
		place(pageHome, t.Home, icons.House, ui.Key1, 0, always),
		place(pageAssist, t.Assist.Title, icons.Sparkles, 0, 0, talks),
		place(pageChats, t.Chats, icons.MessagesSquare, ui.Key2, 0, always),
		place(pageSessions, t.Sessions2, icons.SquareTerminal, ui.Key3, 0, always),
		place(pagePeople, t.People, icons.Users, ui.Key4, 0, always),
		place(pageDaily, t.Daily.Title, icons.BookOpen, ui.Key5, 1, always),
		place(pageTodos, t.Todos.Title, icons.ClipboardList, ui.Key6, 1, todos),
		place(pageDates, t.Dates.Title, icons.CalendarDays, ui.Key7, 1, dates),
		place(pageMemory, t.Memory.Title, icons.Brain, 0, 1, remembers),
		place(pageTools, t.Tools.Title, icons.Blocks, ui.Key8, 1, tools),
		place(pageMail, t.Mail, icons.Mail, ui.Key9, 2, mail),
		place(pageDouyin, t.Douyin.Name, icons.MessageCircle, 0, 2, func(x desk.Snapshot) bool { return x.Douyin != nil }),
		place(pageWeCom, t.WeCom.Name, icons.MessageCircle, 0, 2, func(x desk.Snapshot) bool { return x.WeCom != nil }),
		place(pageFront, t.Front.Name, icons.MessagesSquare, 0, 2, func(x desk.Snapshot) bool { return x.Front != nil }),
		place(pageSettings, t.Settings, icons.Settings, ui.KeyComma, 3, always),
	}
	if m.host != nil && m.narrow() {
		return slices.DeleteFunc(all, func(p Place) bool { return !slices.Contains(farPages, p.ID) })
	}
	return all
}

// Places are the pages that the sidebar shows now.
func (m *Model) Places() (out []Place) {
	for _, p := range m.places() {
		if p.shows() {
			out = append(out, p)
		}
	}
	return out
}

// menuIcons are the icons of the menus, made once. Only the main thread has menus.
var menuIcons = map[*ui.SVG]*mygo.MenuIcon{}

// MenuIcon is an icon in the color of a menu's text.
func MenuIcon(of *ui.SVG) *mygo.MenuIcon { return menuIcon(of, true) }

// MoodIcon is one that keeps its own colors.
func MoodIcon(of *ui.SVG) *mygo.MenuIcon { return menuIcon(of, false) }

func menuIcon(of *ui.SVG, tinted bool) *mygo.MenuIcon {
	i, ok := menuIcons[of]
	if !ok {
		var err error
		if i, err = mygo.NewMenuIconSVG(of, tinted); err != nil {
			log.Println("menu:", err)
		}
		menuIcons[of] = i
	}
	return i
}

// Help is a line of the help menu.
type Help struct {
	Label string
	Icon  *ui.SVG
	Do    func()
	// Here: it shows in the window, and not on the web.
	Here bool
}

const repo = "https://github.com/leeguooooo/shikigami"

// Helps is where somebody finds out more.
func (m *Model) Helps() []Help {
	t := m.T
	web := func(at string) func() {
		return func() {
			if err := mygo.Shell.OpenExternal(at); err != nil {
				m.fail(err)
			}
		}
	}
	how := repo + "/blob/main/docs/oncall.md"
	if t.Locale == "zh-Hans" {
		how = repo + "/blob/main/docs/oncall.zh-CN.md"
	}
	return []Help{
		{t.Menu.Guide, icons.BookOpen, web(how), false},
		{t.Menu.News, icons.Sparkles, func() { m.whatsNew.Set(true) }, true},
		{t.Menu.Report, icons.MessageCircle, web(repo + "/issues/new"), false},
		{t.Privacy, icons.ShieldCheck, func() { m.website("privacy/") }, false},
	}
}

func (m *Model) helpButton() {
	iconButton(icons.Help, m.T.Menu.Help, func() {}).PopoverMenuButton(func(menu *ui.Menu) {
		for i, x := range m.Helps() {
			if i == len(m.Helps())-1 {
				menu.Separator()
			}
			menu.Item(x.Label).Icon(MenuIcon(x.Icon)).OnClick(x.Do)
		}
	})
}

// trouble is what keeps new messages from an answer, and the one step that
// mends it.
type trouble struct {
	title, sub string
	// fix is the name of the step, empty where it cannot be taken from here.
	fix string
	do  desk.Action
	// lead is the app whose own window leads through signing in, instead of do.
	lead desk.App
	// back is the app that a phone signs in to again, instead of do.
	back desk.App
	// set is the setting where the step is taken, instead of do.
	set string
}

// larkAway is what the service says where Lark does not answer, such as without
// a network, and empty otherwise. The sign-in may well hold then.
func (m *Model) larkAway() string {
	x := m.snap.Get()
	if c := find(x.Apps, func(c desk.Connection) bool { return c.App == desk.Lark }); x.Fault == desk.LarkOffline && c.State == "trouble" {
		return c.How
	}
	return ""
}

// trouble is the worst there is now, nil for none. An app that cannot be read
// counts only where something in it is looked after.
func (m *Model) trouble() *trouble {
	x, t := m.snap.Get(), m.T
	name := func(app desk.App) string { return t.Net.Apps[string(app)] }
	switch x.Fault {
	case desk.NoFault:
	case desk.LarkOffline:
		out := &trouble{title: t.Menu.Unread(name(desk.Lark)), sub: t.Menu.Expired, fix: t.FaultFix[x.Fault], do: desk.Action{Do: desk.Retry}}
		if how := m.larkAway(); how != "" { // signing in again would not help
			out.sub, out.fix = how, t.Apps.Again
		} else if !m.afar() {
			out.lead = desk.Lark
		} else if m.seals() != nil {
			out.fix, out.back = t.Back.Yes, desk.Lark
		}
		return out
	default:
		return &trouble{title: t.FaultTitle, sub: t.FaultBody[x.Fault], fix: t.FaultFix[x.Fault], do: desk.Action{Do: desk.Retry}}
	}
	if x.Paused {
		return nil // nobody expects an answer
	}
	for _, c := range m.listed(false) {
		if !c.Connected || c.App == desk.Lark || !m.looksAfter(c.App) {
			continue
		}
		out := &trouble{title: t.Menu.Unread(name(c.App)), sub: t.Menu.Expired, do: desk.Action{Do: desk.Connect, App: c.App}}
		if c.Step == "held" {
			continue // mood says it, and there is nothing to mend
		}
		switch c.State {
		case "signin":
			// What the service says names a command here, and the button needs none.
			out.fix = t.Menu.SignIn(name(c.App))
			if c.App == desk.WeChat {
				out.sub, out.fix = t.Apps.WeChatShut, t.Apps.OpenWeChat
				if at := t.WxSteps.At[c.Step]; at != "" {
					out.sub = at
				}
				if weChatNeedsSetup(c.Step) {
					out.fix, out.do = t.Apps.SetUp, weChatSetupAction()
				}
				switch c.Step {
				case "renew", "copy", "finish", "code", "account", "repair":
					out.fix = t.Apps.SetUp
				case "scan":
					out.sub = t.WxSteps.Scan // the other button is in the settings
				}
			}
			if slices.Contains(windowed, c.App) {
				out.lead = c.App
			}
		case "trouble":
			out.sub, out.fix = c.How, t.Apps.Again
			if c.App == desk.WeChat {
				out.fix = t.Apps.SetUp
			}
		default:
			continue
		}
		if m.afar() {
			out.fix, out.lead = "", "" // that is done at the Mac
			if c.State == "signin" && m.seals() != nil && slices.Contains(desk.Backs, c.App) {
				out.fix, out.back = t.Back.Yes, c.App
			} else if c.State == "signin" && onPhone {
				out.sub += "\n" + t.Back.OnMac(name(c.App))
			}
		}
		return out
	}
	if x.NoApp() {
		return nil // that comes first
	}
	return m.noAI()
}

// looksAfter tells that on-call has something to do in an app.
func (m *Model) looksAfter(app desk.App) bool {
	x := m.snap.Get()
	if app == desk.WeChat && x.WeChatAll {
		return true
	}
	for _, c := range x.Chats {
		if c.App == app && c.State != desk.Off {
			return true
		}
	}
	return false
}

// mends is the button for the trouble there is.
func (m *Model) mends(open func()) ui.Element {
	return button(func() string {
		if x := m.trouble(); x != nil {
			return x.fix
		}
		return ""
	}, nil, primary, func() { m.Mend(open) }).Disabled(m.locked)
}

// Mend takes the step that mends what is broken. open brings up the window: for
// a step that is taken there, and to say why it did not work.
func (m *Model) Mend(open func()) {
	if ui.Untrack(m.phase.Get) == failed {
		if !reloads(m.fault.Peek()) {
			open()
			return
		}
		m.Reload()
		return
	}
	x := ui.Untrack(m.trouble)
	if x == nil {
		return // it mended itself meanwhile
	}
	if x.lead != "" {
		open()
		m.connect(x.lead)
		return
	}
	if x.back != "" {
		m.agreeHere(desk.BackAsk(x.back), false)
		return
	}
	if x.set != "" {
		open()
		m.toSetting(x.set)
		return
	}
	m.take(x.do, open)
}

// take does what a menu asks for. open brings up the window to say why it did
// not work.
func (m *Model) take(do desk.Action, open func()) {
	if m.locked.Peek() {
		open()
		m.fail(desk.ErrReadOnly)
		return
	}
	go func() {
		_, err := m.svc.Do(context.Background(), do)
		m.post(func() {
			if err != nil {
				open()
				m.fail(err)
				return
			}
			m.done(do)
		})
	}()
}

// reloads tells that asking the service again is the step for a fault that
// shows nothing; the others are seen to on their page.
func reloads(why desk.Fault) bool { return why == desk.Silent || why == desk.TooOld }

// Glance is the least that says how things are, for the menu bar.
type Glance struct {
	Ready, Paused, Trouble bool
	// Title and Sub say it in words, Icon as a picture.
	Title, Sub string
	Icon       *ui.SVG
	// Fix is the name of the step that mends it, for Mend; empty for none.
	Fix string
	// Asks is how many matters wait for the user.
	Asks int
	// Pages are the IDs of those in the sidebar.
	Pages string
	// Newer is a version of the app that waits for the user, or for the app to
	// start again.
	Newer string
	// Installed: it only has to start.
	Installed bool
	// Leave is what the menus say of the user's own leave.
	Leave string
	// Watch is what they say for looking at on-call.
	Watch string
}

func (m *Model) Glance() Glance {
	m.spoken.Get() // the words are part of it
	x, t := m.snap.Get(), m.T
	g := Glance{Ready: m.phase.Get() == ready, Paused: x.Paused}
	g.Watch, _ = m.WatchItem(nil)
	switch m.phase.Get() {
	case loading:
		g.Title, g.Icon = t.Loading, icons.DutyNone
	case failed:
		why := m.fault.Get()
		w := t.Failures[why]
		g.Trouble, g.Title, g.Icon = true, w.Title, icons.DutyBroken
		if reloads(why) {
			g.Fix = w.Fix
		}
	default:
		now, broken := m.mood(), m.trouble()
		g.Title, g.Sub, g.Asks = now.title, now.sub, m.waiting()
		switch {
		case broken != nil:
			g.Trouble, g.Fix, g.Icon = true, broken.fix, icons.DutyBroken
		case x.Paused:
			g.Icon = icons.DutyPaused
		case x.Trial:
			g.Icon = icons.DutyTrying
		case now.tone == toneWait:
			g.Icon = icons.DutyPaused
		case now.tone == toneQuiet:
			g.Icon = icons.DutyNone
		default:
			g.Icon = icons.DutyOn
		}
	}
	var ids []string
	for _, p := range m.Places() {
		ids = append(ids, p.ID)
	}
	g.Pages = strings.Join(ids, " ")
	g.Leave, _ = m.LeaveItem()
	switch u := m.Updates.Get(); u.says() {
	case "ready":
		g.Newer, g.Installed = u.Found, true
	case "found":
		g.Newer = u.Found
	}
	return g
}

// parting is the line between two groups of pages.
func parting() {
	ui.Box().Style(s.Height(1), s.Margin(7, 8), s.Background(hairline), s.NoShrink(true))
}
