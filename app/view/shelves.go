package view

import (
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/words"
)

// The settings are sorted in six groups. The first page has a search and a line
// for each of them, which says how it stands. What takes much room in a group
// has a page of its own below it. Every setting is noted in knobs, with the page
// it is on: that is what the search finds and what the rest of the app leads to.

// The groups, and the pages below them.
const (
	setGeneral = "general"
	setLinks   = "links"
	setAI      = "ai"
	setTrust   = "trust"
	setDevices = "devices"
	setAbout   = "about"

	setNotices   = "notices"
	setPermits   = "permits"
	setIsland    = "island"
	setLogin     = "login"
	setMarks     = "marks"
	setDelegates = "delegates"
	setLearn     = "learning"
	setRules     = "rules"
	setTrusted   = "trusted"
	setExcept    = "except"
	setAllowed   = "allowed"
	setProblems  = "problems"
)

// madeShelf is the value of madeOn for one of these pages, which follows after a
// colon.
const madeShelf = "in"

type shelf struct {
	id, in string // in is the group of a page, empty for a group
	icon   *ui.SVG
	name   func(*words.Text) string
	draw   func(*Model)
}

func shelves() []shelf {
	group := func(id string, icon *ui.SVG, draw func(*Model)) shelf {
		return shelf{id, "", icon, func(t *words.Text) string { return t.Shelves.Names[id] }, draw}
	}
	return []shelf{
		group(setGeneral, icons.SlidersHorizontal, (*Model).generalPage),
		group(setLinks, icons.ArrowLeftRight, (*Model).linksPage),
		group(setAI, icons.Sparkles, (*Model).aiPage),
		group(setTrust, icons.ShieldCheck, (*Model).trustPage),
		group(setDevices, icons.Monitor, (*Model).devicesPage),
		group(setAbout, icons.Info, (*Model).aboutPage),

		{setNotices, setGeneral, nil, func(t *words.Text) string { return t.Notify.Title }, (*Model).noticeSection},
		{setPermits, setGeneral, nil, func(t *words.Text) string { return t.Permits.Title }, (*Model).permitSection},
		{setIsland, setGeneral, nil, func(t *words.Text) string { return t.Shelves.Island }, (*Model).islandPage},
		{setLogin, setLinks, nil, func(t *words.Text) string { return t.Receive.Title }, (*Model).receiveSection},
		{setMarks, setAI, nil, func(t *words.Text) string { return t.Net.MarkTitle }, (*Model).markSection},
		{setDelegates, setAI, nil, func(t *words.Text) string { return t.DelegateSection }, (*Model).delegateSection},
		{setLearn, setAI, nil, func(t *words.Text) string { return t.LearnSection }, (*Model).learnPage},
		{setRules, setTrust, nil, func(t *words.Text) string { return t.InForce.Title }, func(m *Model) { m.rulesPage("") }},
		{setTrusted, setTrust, nil, func(t *words.Text) string { return t.TrustedList }, (*Model).trustedPage},
		{setExcept, setTrust, nil, func(t *words.Text) string { return t.Allowed.Except }, (*Model).exceptPage},
		{setAllowed, setTrust, nil, func(t *words.Text) string { return t.Allowed.Title }, (*Model).allowed},
		{setProblems, setAbout, nil, func(t *words.Text) string { return t.Problems.Title }, (*Model).problemSection},
	}
}

func shelfOf(id string) shelf { return find(shelves(), func(x shelf) bool { return x.id == id }) }

// knob is one setting: the page it is on, and what the search finds it by. One
// with the ID of its page is the page itself.
type knob struct{ id, on, title, about string }

// linkName is what the settings call an app that can be connected.
func linkName(t *words.Text, a desk.App) string {
	switch a {
	case desk.FrontBot:
		return t.Front.Bot
	case desk.WeCom:
		return t.WeCom.Name
	}
	return t.Net.Apps[string(a)]
}

// knobs are the settings that are there now, in the words of t.
func (m *Model) knobs(t *words.Text) (out []knob) {
	add := func(there bool, on, id, title string, about ...string) {
		if there {
			out = append(out, knob{id, on, title, strings.Join(about, " ")})
		}
	}
	x := m.snap.Get()
	here := !m.narrow()          // else no more than a phone gets
	own := here && m.host == nil // what is only done sitting at it
	app := func(a desk.App) string { return linkName(t, a) }

	if m.host == nil {
		var tongues []string
		for _, tag := range words.Tags {
			tongues = append(tongues, words.Names[tag])
		}
		add(true, setGeneral, "language", t.Tongue(), append(tongues, t.Language)...)
		add(true, setGeneral, "look", t.Appearance, t.Appearances[:]...)
	}
	add(here && x.Awake != nil && m.fits(partSleep), setGeneral, "awake", t.Awake.Setting, t.Awake.Sub)
	if a := t.Assist.Aloud; m.Ear != nil && onPhone {
		add(true, setGeneral, "aloud", a.Section, a.Voice, a.VoiceSub, a.How)
	}
	if u := t.Update; here && m.Updater != nil {
		add(true, setGeneral, "update", u.Title, u.Check, t.AppVersion, t.Version)
		add(true, setGeneral, "update auto", u.Auto, u.AutoSub)
		add(m.Updates.Get().Auto, setGeneral, "update when", t.Pace.When, append(t.Pace.Whens[:], t.Pace.Subs[:]...)...)
		add(true, setGeneral, "update reopen", t.Pace.Reopen, t.Pace.ReopenSub)
		add(true, setGeneral, "update news", u.What, t.Pace.News)
		add(m.brewing() != "", setGeneral, "brew", "Homebrew", u.BrewSub)
	}
	if n := t.Notify; here && x.Notify != nil {
		add(true, setNotices, setNotices, n.Title, n.How[desk.Banner], n.How[desk.List])
		add(true, setNotices, "decide", n.Decide, n.DecideSub)
		add(true, setNotices, "fault", n.Fault, n.FaultSub)
		add(true, setNotices, "fyi", n.FYI, n.FYISub)
		add(!m.noLark(), setNotices, "away", n.Lark, n.LarkSub)
		add(m.noLark() && x.Notify.App != "", setNotices, "away", n.Away(x.Notify.App), n.AwaySub)
		add(true, setNotices, "quiet", n.Quiet, n.QuietSub)
		add(own && !m.NoIsland, setNotices, "stay", n.Stay, n.StaySub)
		add(own, setNotices, "try", n.Try, n.TrySub)
	}
	if p := t.Permits; own {
		for i, y := range m.permits() {
			if i == 0 {
				add(true, setPermits, setPermits, p.Title, "macOS")
			}
			add(true, setPermits, "permit "+y.what, p.Names[y.what], p.Title, p.About[y.what])
		}
	}
	if n, there := t.Notify, m.placesIsland(); here && x.Notify != nil && (m.knowsIsland() || there) {
		add(true, setIsland, setIsland, t.Shelves.Island, n.How[desk.OnIsland])
		add(m.knowsIsland(), setIsland, "steady", n.Steady, n.SteadySub)
		add(there, setIsland, "place", n.Place, n.PlaceSub, n.Sides[0], n.Sides[1], n.Sides[2])
		add(there && m.severalScreens(), setIsland, "screen", n.Screen, n.ScreenSub)
	}

	if here {
		// Also what is not connected: that is where it is done.
		for _, c := range m.listed(true) {
			add(true, setLinks, "app "+string(c.App), app(c.App), t.Apps.Title, t.Apps.Connect)
		}
		add(m.showsSite(), setLinks, "douyin", t.Douyin.Name, t.Apps.Title, t.Fit.Douyin)
		add(x.Mail != nil, setLinks, "mail", t.Mail, t.Apps.Title, t.Fit.Mail)
		add(m.MacEvents != nil, setLinks, "calendar", t.Dates.MacTitle, t.Apps.Title, t.Fit.Calendar)
		add(x.Notes != nil, setLinks, "notes", t.Notes.Title, t.Apps.Title, t.Fit.Notes)
		r, posts := t.Receive, m.receive().X
		add(posts != nil && posts.Browser == "", setLinks, "posts", r.XTitle, r.XNew)
		add(len(m.receive().Apps) > 0 || posts != nil && posts.Browser != "", setLogin, setLogin, r.Title, r.Sub)
		for _, y := range m.receive().Apps {
			add(true, setLogin, "login "+string(y.App), app(y.App), t.Shelves.Login, r.Title)
		}
		add(posts != nil && posts.Browser != "", setLogin, "posts", r.XTitle, r.XOff)
		add(posts != nil && posts.Browser != "" && posts.On, setLogin, "comments", r.Comments, r.CommentsSub)
	}

	if a := t.AI; here {
		if x.AI != nil {
			var names []string
			for _, y := range x.AI.Found {
				names = append(names, y.Name)
			}
			add(true, setAI, "which ai", a.Setting, append(names, a.SettingSub, a.Model)...)
			add(x.AI.Sorter != nil, setAI, "small", a.Tidy, a.TidySub, a.Model)
			add(x.AI.Sorter == nil && x.AI.Small != "", setAI, "small", a.Small, a.SmallSub(x.AI.Small))
			add(len(spares(x.AI)) > 0, setAI, "spare", a.Spare, a.SpareSub)
			add(x.AI.Spent != nil && len(x.AI.Spent.Week) > 0, setAI, "spent", a.Spent, a.Week, a.SpentNote)
			add(m.sorts(), setAI, "sort", a.Sort, a.SortSub)
		}
		add(x.Folder != "" && m.fits(partFolder), setAI, "folder", t.Folder.Title, t.Folder.Text)
		add(x.Voice != nil && m.fits(partVoice), setAI, "voice", t.Voice.Setting, t.Voice.Sub)
		add(x.Marks != nil && m.fits(partMarks), setMarks, setMarks, t.Net.MarkTitle, t.Net.MarkSub, t.Net.MarkOn, t.Net.MarkOff)
		add(x.Delegates != nil && m.fits(partDelegates), setDelegates, setDelegates, t.DelegateSection, t.GraveToo, t.GraveSub)
		learns := m.fits(partLearn)
		add(learns || x.Learning.Known > 0, setLearn, setLearn, t.LearnSection)
		add(learns, setLearn, "learn", t.KeepLearning, t.LearnOff)
		add(x.Learning.Known > 0, setLearn, "forget", t.ForgetAll, t.ForgetSub)
	}

	add(m.hasRules(), setRules, setRules, t.InForce.Title, t.InForce.Sub)
	if here {
		add(x.Free != nil, setTrust, "free", t.FreeHand, t.FreeSub)
		add(m.fits(partAll), setTrust, "all", t.TrustAll, t.TrustAllSub)
		add(m.fits(partTrust), setTrusted, setTrusted, t.TrustedList, t.TrustSection)
		add(m.fits(partAll) && len(x.Except) > 0, setExcept, setExcept, t.Allowed.Except, t.Allowed.ExceptSub)
		add(x.Allowed != nil || len(x.Plugins) > 0, setAllowed, setAllowed, t.Allowed.Title, t.Allowed.Sub)
		add(len(x.Plugins) > 0, setAllowed, "plugins", t.Allowed.Plugins, t.Allowed.PluginsSub)
	}

	switch w := t.Macs; {
	case onPhone:
		add(m.seals() != nil, setDevices, "seal", t.Seal.Row, t.Seal.Title, t.Seal.On, t.Seal.Off)
		add(m.paired == nil, setDevices, "pair", t.MacSection, t.Unpair, t.UnpairSub)
	case m.host != nil:
		add(true, setDevices, "pair", w.Section, w.Rename, w.Part)
	case m.Phones != nil:
		add(m.devices() > 0, setDevices, "paired", w.Section, w.Rename, w.Part, w.AllLet, t.Seal.Can, t.Seal.Back)
		if m.Macs == nil {
			add(true, setDevices, "pair", t.ConnectPhone, t.ConnectPhoneSub)
			break
		}
		add(true, setDevices, "pair", w.Connect, w.ConnectSub, t.PasteLink)
		add(true, setDevices, "let", w.Let, w.LetSub, w.Show)
	}
	if b := t.Backup; here && x.Backup != nil {
		add(true, setDevices, "backup", b.Title, b.Daily, b.Goes, b.Back)
		add(true, setDevices, "copy", b.File, b.FileSub, b.Save, b.Open)
	}

	add(m.Updater == nil && m.AppVersion != "", setAbout, "app version", t.AppVersion)
	add(m.Updater == nil, setAbout, "version", t.Version)
	add(true, setAbout, "running", t.Running)
	add(true, setAbout, "health", t.Health)
	add(true, setAbout, "made", t.Made.Title, t.Made.Sub)
	add(true, setAbout, "privacy", t.Privacy)
	if here {
		c := m.Stats.Get()
		add(c.Counted && c.State != "", setAbout, "count", t.Stats.Setting, t.Stats.Asks)
		add(m.Problems.Get().Mode != "", setProblems, setProblems, t.Problems.Title, t.Problems.Who, t.Problems.Subs[0])
		add(own, setAbout, "support", t.Support.Title, t.Support.Sub)
		add(m.past.Get().PutAway != nil, setAbout, "put away", t.PutAway, t.Sessions2)
	}
	return out
}

// has tells whether anything is on a page, or on one below it.
func (m *Model) has(id string) bool {
	return slices.ContainsFunc(m.knobs(m.T), func(k knob) bool { return k.on == id || shelfOf(k.on).in == id })
}

// holds tells whether anything stands on the page itself.
func (m *Model) holds(id string) bool {
	return slices.ContainsFunc(m.knobs(m.T), func(k knob) bool { return k.on == id })
}

// sought are the settings that a search finds, in any of the languages: those
// by their name first.
func (m *Model) sought(query string) []knob {
	named, told := map[string]bool{}, map[string]bool{}
	for _, tag := range words.Tags {
		for _, k := range m.knobs(words.For(tag)) {
			key := k.on + " " + k.id
			if matches(k.title, query) {
				named[key] = true
			} else if matches(k.about, query) {
				told[key] = true
			}
		}
	}
	var first, rest []knob
	for _, k := range m.knobs(m.T) {
		switch key := k.on + " " + k.id; {
		case named[key]:
			first = append(first, k)
		case told[key]:
			rest = append(rest, k)
		}
	}
	return append(first, rest...)
}

// wayTo is where a setting is: its group, and the page below it.
func (m *Model) wayTo(k knob) string {
	x := shelfOf(k.on)
	if x.in == "" {
		return x.name(m.T)
	}
	way := shelfOf(x.in).name(m.T)
	if k.id != k.on {
		way += " > " + x.name(m.T)
	}
	return way
}

// enter opens a page of the settings, "" for the first.
func (m *Model) enter(id string) {
	if id == setTrust && onPhone { // it has nothing else there
		id = setRules
	}
	switch id {
	case "":
		m.madeOn.Set("")
	case setRules:
		m.madeOn.Set(madeRules)
	default:
		m.madeOn.Set(madeShelf + ":" + id)
	}
}

// goUp goes back to the group of a page, and from a group to the first page.
func (m *Model) goUp(id string) {
	up := shelfOf(id).in
	if up == setTrust && onPhone {
		up = ""
	}
	m.enter(up)
}

// shineFor is how long the setting that one was led to stands out.
const shineFor = 1800 * time.Millisecond

// toSetting leads to one setting from anywhere, or to one of the pages.
func (m *Model) toSetting(id string) {
	k := find(m.knobs(m.T), func(k knob) bool { return k.id == id })
	m.jump(func() {
		m.leadTo(pageSettings)
		switch {
		case k.on != "":
			m.enter(k.on)
			m.shine(id)
		case shelfOf(id).id != "" && m.has(id):
			m.enter(id)
		}
	})
}

func (m *Model) shine(id string) {
	m.aim.Set(id)
	if id == "" {
		return
	}
	time.AfterFunc(shineFor, func() {
		m.post(func() {
			if m.aim.Peek() == id {
				m.aim.Set("")
			}
		})
	})
}

// stood hears of every setting that is drawn, for the tests.
var stood = func(id string) {}

// item is where a setting stands: led to, it scrolls into view and shines.
func (m *Model) item(id string, fn func()) {
	stood(id)
	e := ui.Column().Style(s.Width(s.Fill), s.NoShrink(true), s.Dynamic(func() s.Attr {
		if m.aim.Get() == id {
			return s.Background(accentTint)
		}
		return s.Background(s.Transparent)
	}), ui.Animate(&ui.Transition{Colors: true, Animation: ui.Animation{Duration: 300 * time.Millisecond}}))
	e.Children(fn)
	if m.aim.Peek() == id {
		m.post(func() { e.ScrollIntoView(ui.ScrollIntoViewOptions{Align: s.Center}) })
	}
}

// itemIf is an item whose row is not always there.
func (m *Model) itemIf(id string, fn func()) {
	there := func() bool { return slices.ContainsFunc(m.knobs(m.T), func(k knob) bool { return k.id == id }) }
	ui.Show(there, func() { m.item(id, fn) })
}

// plate is a card on a page whose head names it.
func plate(fn func()) { ui.Column().Style(card).Children(fn) }

// door is the line that leads to a page, with how it stands there.
func (m *Model) door(x shelf) {
	name := x.name(m.T)
	at := ui.NewMemo(func() standing { return m.stands(x.id) })
	ui.ButtonBase().Label(name).OnClick(func() { m.jump(func() { m.enter(x.id) }) }).Style(row, s.Width(s.Fill), s.Justify(s.Start), s.Hover(s.Background(s.Palette.SurfaceHover))).Children(func() {
		if x.icon != nil {
			glyph(x.icon, toneQuiet, 32)
		}
		ui.Column().Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(name).Style(strong)
			ui.Show(func() bool { return at.Get().text != "" }, func() {
				ui.Text(func() string { return at.Get().text }).Style(small, s.Dynamic(func() s.Attr {
					if at.Get().bad {
						return s.TextColor(amber)
					}
					return s.TextColor(s.Palette.TextMuted)
				}))
			})
		})
		ui.Show(func() bool { return at.Get().bad }, func() {
			ui.Icon(icons.CircleAlert).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
		})
		ui.Icon(icons.ChevronRight).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
	})
}

// doors are the lines to those of the pages that have anything on them.
func (m *Model) doors(ids ...string) {
	there := func() []string {
		return slices.DeleteFunc(slices.Clone(ids), func(id string) bool { return !m.has(id) })
	}
	ui.Show(func() bool { return len(there()) > 0 }, func() {
		plate(func() {
			ui.For(there, func(id string) string { return id }, func(id string) {
				between(func() bool { l := there(); return len(l) == 0 || l[0] == id })
				m.door(shelfOf(id))
			})
		})
	})
}

// settingsHome is the first page.
func (m *Model) settingsHome() {
	t := m.T.Shelves
	query := stays(m, "find", ui.NewSignal(""))
	searching := func() bool { return strings.TrimSpace(query.Get()) != "" }
	m.column(m.T.Settings, nil)
	m.sheet(func() {
		if !onPhone {
			m.twiceNote()
		}
		ui.SearchField(query).Placeholder(t.Find).Label(t.Find).Style(s.Height(34))
		ui.Show(func() bool { return !searching() }, func() {
			m.doors(setGeneral, setLinks, setAI, setTrust, setDevices, setAbout)
			m.onlyThere()
			if m.Demo {
				ui.Text(m.T.Demo).Style(small, s.TextAlign(s.Center))
			}
		})
		ui.Show(searching, func() {
			found := ui.NewMemoFunc(func() []knob { return m.sought(query.Get()) }, slices.Equal[[]knob])
			ui.Show(func() bool { return len(found.Get()) > 0 }, func() {
				plate(func() {
					ui.For(found.Get, func(k knob) knob { return k }, func(k knob) {
						between(func() bool { l := found.Get(); return len(l) == 0 || l[0] == k })
						m.inRow(k.title, m.wayTo(k), func() { m.jump(func() { m.enter(k.on); m.shine(k.id) }) })
					})
				})
			})
			ui.Show(func() bool { return len(found.Get()) == 0 }, func() {
				ui.Text(t.None).Style(small, s.TextAlign(s.Center))
			})
		})
	})
}

func (m *Model) generalPage() {
	t := m.T
	if m.host == nil { // another Mac keeps its own
		plate(func() {
			m.item("language", func() {
				ui.Row().Style(row).Children(func() {
					ui.Icon(icons.Globe).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
					ui.Text(t.Tongue()).Style(strong, s.Grow(1))
					ui.SelectNamed(m.Language, append([]string{""}, words.Tags...), func(tag string) string {
						if tag == "" {
							return t.Appearances[0]
						}
						return words.Names[tag]
					}).Label(t.Language).Style(s.Width(200)).OnChange(func() { m.Choose(m.Language.Peek()) })
				})
			})
			line()
			m.item("look", func() {
				ui.Row().Style(row).Children(func() {
					ui.Text(t.Appearance).Style(strong, s.Grow(1))
					ui.Segmented(m.Appearance, t.Appearances[:]...).Label(t.Appearance)
				})
			})
		})
	}
	m.where(partSleep, m.awakeSetting)
	if m.Ear != nil && onPhone {
		m.item("aloud", m.aloudSection)
	}
	if m.Updater != nil && !m.afar() {
		m.updateSection()
	}
	m.doors(setNotices, setPermits, setIsland)
}

func (m *Model) linksPage() {
	m.connections()
	m.doors(setLogin)
}

func (m *Model) aiPage() {
	ui.Show(func() bool { return m.holds(setAI) }, func() {
		plate(func() {
			m.aiSetting()
			m.where(partFolder, m.folderSetting)
			m.where(partVoice, m.voiceSetting)
			seamless()
		})
	})
	m.doors(setMarks, setDelegates, setLearn)
}

// learnPage is what is learned from the chats, and the way to forget it.
func (m *Model) learnPage() {
	t := m.T
	known := func() bool { return m.snap.Get().Learning.Known > 0 }
	plate(func() {
		m.where(partLearn, func() { m.item("learn", m.learnSetting) })
		ui.Show(known, func() {
			ui.Show(func() bool { return m.fits(partLearn) }, line)
			m.item("forget", func() {
				setting(t.ForgetAll, t.ForgetSub, func() {
					button(t.Forget, nil, danger, func() { m.Do(desk.Action{Do: desk.Forget}) }).Disabled(m.locked)
				})
			})
		})
	})
}

// trustPage is what goes ahead without asking.
func (m *Model) trustPage() {
	t, at := m.T, m.snap.Get
	ui.Show(func() bool { return m.holds(setTrust) }, func() {
		plate(func() {
			ui.Show(func() bool { return at().Free != nil }, func() {
				m.item("free", func() {
					setting(t.FreeHand, func() string {
						if f := at().Free; f != nil && f.On {
							return t.FreeDone(f.Done)
						}
						return t.FreeSub
					}, func() {
						m.toggle(t.FreeHand, func() bool { f := at().Free; return f != nil && f.On }, m.pair(desk.Free, desk.Unfree, desk.Lark))
					})
				})
				m.where(partAll, line)
			})
			m.where(partAll, func() {
				m.item("all", func() {
					setting(t.TrustAll, t.TrustAllSub, func() {
						m.toggle(t.TrustAll, func() bool { return at().TrustAll }, m.pair(desk.TrustAll, desk.DistrustAll, desk.Lark))
					})
				})
			})
		})
	})
	m.doors(setRules, setTrusted, setExcept, setAllowed)
}

func (m *Model) devicesPage() {
	switch {
	case onPhone:
		m.sealSection()
		m.macSection()
	case m.host != nil:
		m.farSection()
		if !m.narrow() {
			m.backupSection()
		}
	default:
		m.deviceSection()
		m.backupSection()
	}
}

func (m *Model) aboutPage() {
	m.aboutSection()
	if m.narrow() {
		return
	}
	m.doors(setProblems)
	m.putAway()
	if m.host == nil {
		plate(m.supportRow)
	}
}

// standing is how a group or a page stands, in a line; bad when something there
// needs the user.
type standing struct {
	text string
	bad  bool
}

// stands says it. What is wrong on a page is also said of its group.
func (m *Model) stands(id string) standing {
	t, w, x := m.T, m.T.Shelves, m.snap.Get()
	well := func(parts ...string) standing { return standing{dotted(parts...), false} }
	bad := func(text string) standing { return standing{text, true} }
	list := func(names []string) string { return strings.Join(names, t.Assist.Between) }
	// below is the first page of a group where something is wrong.
	below := func(ids ...string) (standing, bool) {
		for _, id := range ids {
			if at := m.stands(id); at.bad && m.has(id) {
				return at, true
			}
		}
		return standing{}, false
	}
	switch id {
	case setGeneral:
		if m.Updater != nil && !m.afar() {
			if at := m.updateState(); strings.HasPrefix(at.does, "failed:") {
				return bad(at.title)
			}
		}
		if at, wrong := below(setNotices, setPermits); wrong {
			return at
		}
		if m.Updater != nil && !m.afar() {
			if at := m.updateState(); at.does == "do" || at.does == "restart" {
				return well(at.title)
			}
		}
		if m.host != nil { // those are of this Mac
			return well(t.Notify.Title)
		}
		return well(words.Names[t.Locale], t.Appearances[max(0, m.Appearance.Get())])
	case setNotices:
		if m.host == nil && m.muted() {
			return bad(t.Notify.Denied)
		}
		if n := m.notify(); n.From != n.To {
			return well(t.InForce.Quiet, t.InForce.Hours(n.From, n.To))
		}
		return well(t.Notify.NeverQuiet)
	case setPermits:
		var denied, unasked []string
		for _, p := range m.permits() {
			switch p.state {
			case "denied":
				denied = append(denied, t.Permits.Names[p.what])
			case "unasked":
				unasked = append(unasked, t.Permits.Names[p.what])
			}
		}
		switch {
		case len(denied) > 0:
			return bad(w.Denied(list(denied)))
		case len(unasked) > 0:
			return well(w.Unasked(list(unasked)))
		}
		return well(t.Permits.State["granted"])
	case setIsland:
		if !m.placesIsland() {
			return well(t.Notify.Steady)
		}
		return well(t.Notify.Sides[max(0, slices.Index([]Side{Left, Middle, Right}, m.IslandAt.Get().Side))])
	case setLinks:
		return m.linksStand(list, below)
	case setLogin:
		var on []string
		for _, r := range m.receive().Apps {
			switch {
			case m.receive().Failed == string(r.App):
				return bad(t.Receive.Failed)
			case r.Auto == "stale":
				return bad(t.Receive.Stale)
			case r.Auto == "on":
				on = append(on, t.Net.Apps[string(r.App)])
			}
		}
		if p := m.receive().X; p != nil && p.On {
			if p.Stopped != "" {
				return bad("X · " + t.Receive.XStopped)
			}
			on = append(on, "X")
		}
		if len(on) == 0 {
			return well(w.LoginOff)
		}
		return well(w.On(list(on)))
	case setAI:
		if no := m.noAI(); no != nil {
			return bad(no.title)
		}
		if at, wrong := below(setLearn); wrong {
			return at
		}
		if x.AI == nil {
			return well(t.Voice.Setting)
		}
		return well(x.AI.Name)
	case setMarks:
		if x.Marks != nil && x.Marks.On {
			return well(t.Net.MarkOn)
		}
		return well(t.Net.MarkOff)
	case setDelegates:
		if n := len(x.Suggested); n > 0 {
			return well(w.Suggested(n))
		}
		var names []string
		for _, d := range x.Delegates {
			if by := deciders(d); !slices.Contains(names, by) {
				names = append(names, by)
			}
		}
		if len(names) == 0 {
			return well(t.NoDelegates)
		}
		return well(list(names))
	case setLearn:
		return standing{m.learned(), x.Learning.On && m.learnTrouble() != "" && !m.held(desk.Lark)}
	case setTrust:
		switch {
		case m.narrow():
			return well(t.InForce.Sub)
		case x.Free != nil && x.Free.On:
			return well(w.On(t.FreeHand))
		case x.TrustAll && m.fits(partAll):
			return well(w.On(t.TrustAll))
		case len(x.Trusts) > 0:
			return well(w.Trusts(len(x.Trusts)))
		}
		return well(t.InForce.Sub)
	case setRules:
		return well(t.InForce.Sub)
	case setTrusted:
		if n := len(x.Trusts); n > 0 {
			return well(w.Count(n))
		}
		return well(t.NobodyTrusted)
	case setExcept:
		return well(w.Count(len(x.Except)))
	case setAllowed:
		if n := len(x.Allowed); n > 0 {
			return well(w.Count(n))
		}
		return well(t.Allowed.None)
	case setDevices:
		switch {
		case onPhone:
			return well(m.remote.Mac())
		case m.host != nil:
			return well(m.name())
		case x.Backup != nil && x.Backup.Failed:
			return bad(t.Backup.Failed)
		}
		paired, newest := "", ""
		if m.Phones != nil {
			if paired = w.Alone; m.devices() > 0 {
				paired = w.Paired(m.devices())
			}
		}
		if x.Backup != nil && len(x.Backup.List) > 0 {
			newest = t.Backup.Newest(m.ago(x.Backup.List[0].At)())
		}
		return well(paired, newest)
	case setAbout:
		if at, wrong := below(setProblems); wrong {
			return at
		}
		if n := len(m.Problems.Get().Waiting()); n > 0 && !m.narrow() {
			return well(t.Problems.Waiting(n))
		}
		both := ""
		if m.AppVersion != "" && m.host == nil {
			both = "App " + m.AppVersion
		}
		if x.Version != "" {
			both = dotted(both, t.AppName+" "+x.Version)
		}
		return well(both)
	case setProblems:
		p := m.Problems.Get()
		if p.Failed > 0 {
			return bad(t.Problems.Failed)
		}
		if n := len(p.Waiting()); n > 0 {
			return well(t.Problems.Waiting(n))
		}
		return well(t.Problems.Modes[max(0, slices.Index(problemModes, p.Mode))])
	}
	return standing{}
}

// linksStand names what is connected, or what of it is out of order.
func (m *Model) linksStand(list func([]string) string, below func(...string) (standing, bool)) standing {
	t, w, x := m.T, m.T.Shelves, m.snap.Get()
	var on, out, down []string
	is := func(b bond, name string, wrong bool) {
		switch linked, _ := m.linkOf(b); {
		case linked && wrong:
			down = append(down, name)
		case linked:
			on = append(on, name)
		}
	}
	for _, c := range m.listed(true) {
		name := linkName(t, c.App)
		if c.Connected && c.State == "signin" {
			out = append(out, name)
			continue
		}
		is(bond(c.App), name, c.State == "trouble" || c.App == desk.FrontBot && m.fronted().Trouble != "")
	}
	is(byDouyin, t.Douyin.Name, false)
	is(byMail, t.Mail, m.mailbox().Trouble != "")
	access := m.MacAccess.Get()
	is(byCalendar, t.Dates.MacTitle, access == "unasked" || access == "denied")
	n := x.Notes
	is(byNotes, t.Notes.Title, n != nil && (n.Trouble != nil || n.State == "old" || n.State == "failed"))
	switch {
	case len(out) > 0:
		return standing{w.SignIn(list(out)), true}
	case len(down) > 0:
		return standing{w.Down(list(down)), true}
	}
	if at, wrong := below(setLogin); wrong {
		return at
	}
	if len(on) == 0 {
		return standing{w.Unlinked, false}
	}
	return standing{w.Linked(list(on)), false}
}
