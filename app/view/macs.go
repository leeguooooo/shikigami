package view

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"log"
	"maps"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/pair"
)

// Macs is the list of the user's other Macs; see pair.Macs.
type Macs interface {
	List() ([]pair.Other, error)
	Pair(ctx context.Context, link string, code func(string), sure <-chan struct{}) error
	Rename(id, name string) error
	Saw(id string, on map[string]json.RawMessage)
	Owe(id string, stop []string) error
	Part(id string) error
	// More asks the user, over there, to let this Mac do everything on it.
	More(id string) error
}

// restAfter is how long the others stay connected with the window behind.
const restAfter = 5 * time.Minute

// farPages are those that another Mac shows here while it lets this one do what a
// phone may.
var farPages = phonePages

// far is another Mac. It has a model of its own, so that its pages, questions
// and drafts never mix with those of this one.
type far struct {
	pair.Other
	m   *Model
	end func() // nil while it is not connected
}

// meeting is where connecting another Mac stands.
type meeting struct {
	at   string // "", ask, wait, code or sure
	code string
}

// renamed is the Mac that gets a name, this one with an empty id.
type renamed struct{ id, name string }

// afar: what is looked at is on another Mac, from a phone or from here. What
// belongs to its screen, or signs in there, is left out.
func (m *Model) afar() bool { return onPhone || m.host != nil }

// narrow: what is looked at shows no more than a phone gets. Another Mac shows
// everything, once the user allowed it over there.
func (m *Model) narrow() bool { return onPhone || m.host != nil && !m.whole }

// chatOpens: the chat can be shown on the Mac in front of the user. From another
// one that takes an address, which not every app has.
func (m *Model) chatOpens(app desk.App) bool {
	return !m.afar() || !m.narrow() && slices.Contains([]desk.App{desk.Lark, desk.Slack, desk.WhatsApp}, app)
}

// sessionOpens: a session can be shown on the Mac in front of the user. One of
// another Mac shows in the Rex of this one.
func (m *Model) sessionOpens() bool { return !m.afar() || !m.narrow() }

// here: what is looked at is on this Mac. If not it says where to press, for what
// takes a file or the clipboard.
func (m *Model) here() bool {
	if m.host == nil {
		return true
	}
	m.say(ui.Toast{Title: m.T.Macs.OnThat(ui.Untrack(m.name))})
	return false
}

// root is the model of this Mac.
func (m *Model) root() *Model {
	if m.host != nil {
		return m.host
	}
	return m
}

// see shows another Mac, or with an empty id this one.
func (m *Model) see(id string) {
	if f := m.fars[id]; f != nil {
		f.start()
	}
	m.showing.Set(id)
}

func (m *Model) looked(id string) *Model {
	if f := m.fars[id]; f != nil {
		return f.m
	}
	return m
}

// MacsChanged shows the list of them anew. It may be called on any goroutine.
func (m *Model) MacsChanged() {
	list, err := m.Macs.List()
	if err != nil {
		log.Println("macs:", err)
		return
	}
	m.post(func() { m.gather(list) })
}

func (m *Model) gather(list []pair.Other) {
	m.heard = func(desk.Snapshot) { m.endShift() }
	has := func(id string) bool { return slices.ContainsFunc(list, func(o pair.Other) bool { return o.ID == id }) }
	if id := m.showing.Peek(); id != "" && !has(id) {
		m.showing.Set("")
	}
	for id, f := range m.fars {
		if !has(id) {
			f.rest()
			delete(m.fars, id)
		}
	}
	for _, o := range list {
		if f := m.fars[o.ID]; f != nil {
			f.Other, f.m.whole = o, o.Scope >= pair.Everything
			continue
		}
		f := &far{Other: o, m: NewModel(nil, m.T, m.post)}
		f.m.host, f.m.whole, f.m.AppIcon = m, o.Scope >= pair.Everything, m.AppIcon
		f.m.say = func(t ui.Toast) { m.say(t) }
		f.m.heard = func(desk.Snapshot) {
			on := map[string]json.RawMessage{}
			for _, d := range ui.Untrack(f.m.dutyOf) {
				on[shiftKey(d)] = d.Scope
			}
			go m.Macs.Saw(o.ID, on)
			m.endShift()
		}
		m.fars[o.ID] = f
		if m.near {
			f.start()
		}
	}
	m.others.Set(list)
	m.offerBack()
}

// offerBack asks whether a Mac that was just connected from here may do
// everything on this one. That the numbers agree is no yes to it: the link can
// have come from somebody else. It waits until that Mac is on the list.
func (m *Model) offerBack() {
	if m.joined == "" || m.letting.Peek().Key != "" {
		return
	}
	o := find(m.others.Peek(), func(o pair.Other) bool { return o.ID == m.joined })
	p := find(m.phones.Peek().Phones, func(p pair.Phone) bool { return o.Key != "" && p.Key == o.Key && p.Mac })
	if p.Key == "" {
		return
	}
	m.joined = ""
	if !p.All() {
		m.letting.Set(pair.Phone{Key: p.Key, Name: o.Called()})
	}
}

func (f *far) start() {
	if f.end != nil {
		return
	}
	svc, end := f.m.host.Reach(f.ID)
	f.m.svc = svc
	maps.DeleteFunc(f.m.bitmaps, func(_ string, b *ui.Bitmap) bool { return b == nil }) // the connection may have ended before they came
	f.m.phase.Set(loading)
	f.m.Start()
	f.end = func() { f.m.Stop(); end() }
}

func (f *far) rest() {
	if f.end != nil {
		f.end()
		f.end = nil
	}
}

// Front tells whether the user looks at the window: only then are the other
// Macs connected, and for a while after.
func (m *Model) Front(on bool) {
	m.fronts++
	if on {
		m.near = true
		m.reread()
		for _, f := range m.fars {
			f.start()
		}
		return
	}
	m.restLater(m.fronts)
}

func (m *Model) restLater(now int) {
	time.AfterFunc(restAfter, func() {
		m.post(func() {
			switch {
			case m.fronts != now:
			case m.unsettled():
				m.restLater(now)
			default:
				m.letGo()
			}
		})
	})
}

func (m *Model) letGo() {
	m.near = false
	for _, f := range m.fars {
		f.rest()
	}
}

// dutyOf is the accounts that are answered for on a Mac that can be seen.
func (m *Model) dutyOf() []desk.Shift {
	x := m.snap.Get()
	if m.phase.Get() != ready || x.Paused || x.Trial {
		return nil
	}
	return slices.DeleteFunc(slices.Clone(x.Duty), func(d desk.Shift) bool { return !d.On })
}

// peers are all that show now besides this one, with their names.
func (m *Model) peers() map[*Model]string {
	r := m.root()
	out := map[*Model]string{}
	for _, o := range r.others.Get() {
		if f := r.fars[o.ID]; f != nil && f.m != m {
			out[f.m] = o.Called()
		}
	}
	if m != r {
		out[r] = r.phones.Get().Name
	}
	return out
}

// elseOnDuty is the name of another one that answers for the same account.
func (m *Model) elseOnDuty() string {
	mine := m.snap.Get().Duty
	var names []string
	for p, name := range m.peers() {
		if slices.ContainsFunc(p.dutyOf(), func(d desk.Shift) bool {
			return slices.ContainsFunc(mine, func(x desk.Shift) bool { return x.App == d.App && x.Who == d.Who })
		}) {
			names = append(names, name)
		}
	}
	if len(names) == 0 {
		return ""
	}
	return slices.Min(names)
}

// twice is another Mac that answers for the same account as this one, and in
// which app.
func (m *Model) twice() (*Model, desk.App) {
	for _, p := range m.models() {
		for _, d := range m.dutyOf() {
			if x, ok := same(p.dutyOf(), d); p != m && ok {
				return p, x.App
			}
		}
	}
	return nil, ""
}

// twiceNote says so, where the switches are.
func (m *Model) twiceNote() {
	m.changeNote()
	t, r := m.T.Macs, m.root()
	type pairOf struct {
		app desk.App
		old bool
	}
	ui.DynamicOn(func() pairOf {
		p, app := m.twice()
		if p == nil || r.changing.Get() != "" {
			return pairOf{}
		}
		c, _ := m.toHere(p)
		return pairOf{app, len(c.move) == 0}
	}, func(x pairOf) {
		if x.app == "" {
			return
		}
		title := t.Twice(m.T.Net.Apps[string(x.app)])
		if x.old {
			amberNote(title, t.TwiceOld, nil)
			return
		}
		// One stops first, and the other goes on with what both looked after.
		keep := func(other bool) func() {
			return func() {
				p, _ := m.twice()
				if p == nil {
					return
				}
				from, to := p, m
				if other {
					from, to = m, p
				}
				c, _ := to.toHere(from)
				c.move = slices.DeleteFunc(c.move, func(d desk.Shift) bool { k, _ := same(to.dutyOf(), d); return !k.On })
				c.stay = nil
				r.propose(c)
			}
		}
		amberNote(title, t.TwiceSub, func() {
			ui.Column().Style(s.Gap(6), s.NoShrink(true)).Children(func() {
				button(func() string {
					p, _ := m.twice()
					if p == nil {
						return ""
					}
					return t.Only(p.name())
				}, nil, plain, keep(true)).Disabled(m.locked)
				button(func() string { return t.Only(m.name()) }, nil, plain, keep(false)).Disabled(m.locked)
			})
		})
	})
}

// stand is how another Mac is, in a line.
func (m *Model) stand(o pair.Other) string {
	f, t := m.fars[o.ID], m.T.Macs
	if f == nil {
		return ""
	}
	switch f.m.phase.Get() {
	case loading:
		return t.Joining
	case ready:
		wait := ""
		if n := f.m.waiting(); n > 0 {
			wait = m.T.Island.Wait(n)
		}
		return dotted(m.T.Online, f.m.mood().title, wait)
	}
	switch f.m.fault.Get() {
	case desk.Unpaired:
		return t.Gone
	case desk.AppOld, desk.TooOld:
		return t.Versions
	case desk.NotSetUp, desk.Missing:
		return dotted(m.T.Online, t.None)
	}
	if o.Seen.IsZero() {
		return t.Off
	}
	if len(o.On) > 0 {
		return dotted(t.Off, t.OnThen(m.ago(o.Seen)()))
	}
	return dotted(t.Off, t.Last(m.ago(o.Seen)()))
}

// switcher is the choice of the Mac to look at, for somebody with several.
func (m *Model) switcher() {
	r := m.root()
	ui.Show(func() bool { return len(r.others.Get()) > 0 }, func() {
		name := func() string {
			if m == r {
				return r.phones.Get().Name
			}
			return m.name()
		}
		ink, ground := s.Palette.Text, quiet
		if m != r {
			ink, ground = accent, accentTint
		}
		ui.Row().Style(s.Padding(0, 10, 8, 10), s.NoShrink(true)).Children(func() {
			b := ui.ButtonBase().Label(name).Style(s.Width(s.Fill), s.Height(36), s.Padding(0, 10), s.Gap(8), s.Radius(9), s.Background(ground), s.Align(s.Center), s.Hover(s.Opacity(.85)))
			b.Children(func() {
				ui.Icon(icons.Monitor).Style(s.Width(16), s.Height(16), s.TextColor(ink), s.NoShrink(true))
				ui.Text(name).Style(strong, oneLine, s.Grow(1), s.MinWidth(0), s.TextColor(ink))
				ui.Icon(icons.ChevronDown).Style(s.Width(14), s.Height(14), s.TextColor(ink), s.NoShrink(true))
			})
			b.PopoverMenuButton(func(menu *ui.Menu) { ui.Untrack(func() bool { r.choose(menu); return true }) })
		})
	})
}

// name is what the user calls the Mac that this model is of.
func (m *Model) name() string {
	r := m.root()
	for _, o := range r.others.Get() {
		if f := r.fars[o.ID]; f != nil && f.m == m {
			return o.Called()
		}
	}
	return r.phones.Get().Name
}

func (m *Model) choose(menu *ui.Menu) {
	t, now := m.T.Macs, m.showing.Peek()
	menu.Item(m.phones.Peek().Name).Subtitle(dotted(t.This, m.mood().title)).Radio(now == "").OnClick(func() { m.see("") })
	for _, o := range m.others.Peek() {
		f := m.fars[o.ID]
		menu.Item(o.Called()).Subtitle(m.stand(o)).Radio(now == o.ID).
			Disabled(f == nil || f.m.phase.Peek() == failed && now != o.ID).
			OnClick(func() { m.see(o.ID) })
	}
	menu.Separator()
	menu.Item(t.ConnectMenu).OnClick(func() { m.meeting.Set(meeting{at: "ask"}) })
}

// lookingAt says on every page of another Mac whose it is.
func (m *Model) lookingAt() {
	if m.host == nil {
		return
	}
	t, r := m.T.Macs, m.host
	bar := ui.Row().DragWindow()
	bar.Style(s.Height(42), s.Gap(8), s.NoShrink(true), s.Align(s.Center), s.Background(accentTint), besideButtons(24, 24, func() float32 { return 0 })).Children(func() {
		ui.Icon(icons.Monitor).Style(s.Width(16), s.Height(16), s.TextColor(accent), s.NoShrink(true))
		ui.Text(func() string { return t.Looking(m.name()) }).Style(strong, oneLine, s.Grow(1), s.MinWidth(0), s.TextColor(accent))
		button(func() string { return t.Back(r.phones.Get().Name) }, icons.RotateCcw, plain, func() { r.see("") })
	})
}

// farSection is what the settings have of another Mac.
func (m *Model) farSection() {
	r, w := m.host, m.T.Macs
	id := r.showing.Peek()
	plate(func() {
		m.device(icons.Monitor, m.name, func() string { return dotted(m.T.Online, m.mood().title) }, func() {
			button(w.Rename, nil, bare, func() { r.renaming.Set(renamed{id, ui.Untrack(m.name)}) })
			button(w.Part, nil, danger, func() { r.carry(func() error { return r.Macs.Part(id) }) })
		})
	})
}

// onlyThere lists what has to be seen on the other Mac itself.
func (m *Model) onlyThere() {
	if m.host == nil {
		return
	}
	if m.whole { // see pair.MayDo
		section(m.T.Macs.Elsewhere2, func() { ui.Text(m.T.Macs.Elsewhere2Sub).Style(small, s.Padding(12, 16)) })
		return
	}
	section(m.T.Macs.Elsewhere, func() {
		ui.Text(m.T.Macs.ElsewhereSub).Style(small, s.Padding(12, 16))
		m.askMore()
	})
}

// askMore puts the question to the user on the other Mac. It is not there with
// an app too old to be asked, nor once they said yes.
func (m *Model) askMore() {
	r, t := m.host, m.T.Macs
	ui.DynamicOn(func() string {
		for _, o := range r.others.Get() {
			if f := r.fars[o.ID]; f != nil && f.m == m && o.Most >= pair.Everything && o.Scope < pair.Everything {
				return o.ID
			}
		}
		return ""
	}, func(id string) {
		if id == "" {
			return
		}
		line()
		ui.Row().Style(s.Padding(12, 16), s.Gap(12), s.Align(s.Center)).Children(func() {
			ui.Text(func() string { return t.MoreSub(m.name()) }).Style(small, s.Grow(1), s.MinWidth(0))
			button(t.More, nil, plain, func() {
				name := ui.Untrack(m.name)
				go func() {
					err := r.Macs.More(id)
					m.post(func() {
						if err != nil {
							m.fail(err)
							return
						}
						m.say(ui.Toast{Title: t.MoreSent(name)})
					})
				}()
			})
		})
	})
}

// unreachable is the whole page of a Mac that does not answer.
func (m *Model) unreachable(why desk.Fault) {
	t := m.T.Macs
	title, body := t.Unreached(ui.Untrack(m.name)), t.UnreachedSub
	switch why {
	case desk.Unpaired:
		title, body = t.Gone, t.GoneSub
	case desk.AppOld, desk.TooOld:
		title, body = t.Versions, t.VersionsSub
	case desk.NotSetUp, desk.Missing:
		title, body = t.None, t.NoneSub
	}
	nothing(icons.Unplug, title, body, func() {
		button(m.T.Failures[desk.Far].Fix, icons.RefreshCw, primary, m.Reload)
	})
}

// phonesOnly are the paired ones without those Macs that can be looked at.
func (m *Model) phonesOnly() []pair.Phone {
	list := m.others.Get()
	return slices.DeleteFunc(slices.Clone(m.phones.Get().Phones), func(p pair.Phone) bool {
		return slices.ContainsFunc(list, func(o pair.Other) bool { return o.Key == p.Key })
	})
}

// devices is how many are paired.
func (m *Model) devices() int { return len(m.others.Get()) + len(m.phonesOnly()) }

// deviceSection is this Mac, the others and the phones, and how to add one.
func (m *Model) deviceSection() {
	if m.Phones == nil {
		return
	}
	t, w := m.T, m.T.Macs
	section(w.Section, func() {
		m.item("paired", func() {
			several := func() bool { return len(m.others.Get()) > 0 }
			ui.Show(several, func() {
				m.device(icons.Monitor, func() string { return m.phones.Get().Name }, func() string { return dotted(w.This, m.mood().title) }, func() {
					button(w.Rename, nil, bare, func() { m.renaming.Set(renamed{name: m.phones.Peek().Name}) }).Label(w.Rename + " " + ui.Untrack(func() string { return m.phones.Get().Name }))
				})
				line()
			})
			ui.For(m.others.Get, func(o pair.Other) string { return o.ID + o.Called() + o.Seen.String() }, func(o pair.Other) {
				m.device(icons.Monitor, func() string { return o.Called() }, func() string { return dotted(m.stand(o), m.mayHere(o.Key)) }, func() {
					m.letButton(o.Key, o.Called())
					button(w.Rename, nil, bare, func() { m.renaming.Set(renamed{o.ID, o.Called()}) }).Label(w.Rename + " " + o.Called())
					button(w.Part, nil, danger, func() { m.carry(func() error { return m.Macs.Part(o.ID) }) }).Label(w.Part + " " + o.Called())
					ui.Show(func() bool { f := m.fars[o.ID]; return f != nil && f.m.phase.Get() == ready }, func() {
						button(w.Switch, nil, plain, func() { m.see(o.ID) }).Label(w.Switch + " " + o.Called())
					})
				})
				line()
			})
			ui.For(m.phonesOnly, func(p pair.Phone) string { return p.Key }, func(p pair.Phone) {
				icon := icons.Smartphone
				if p.Mac {
					icon = icons.Monitor
				}
				m.device(icon, func() string { return p.Name }, func() string {
					can := ""
					if m.sealedPhone(p.Key) {
						can = m.T.Seal.Can
					}
					if m.phones.Get().Online[p.Key] {
						return dotted(t.Online, cmp.Or(can, m.mayHere(p.Key)))
					}
					return dotted(t.PairedAgo(m.ago(p.Since)()), m.mayHere(p.Key), can)
				}, func() {
					m.sealBack(p.Key, p.Name)
					m.letButton(p.Key, p.Name)
					button(w.Part, nil, danger, func() { m.carry(func() error { return m.Phones.Remove(p.Key) }) }).Label(w.Part + " " + p.Name)
				})
				line()
			})
		})
		if m.Macs == nil {
			m.item("pair", func() {
				setting(t.ConnectPhone, t.ConnectPhoneSub, func() { button(w.Show, nil, plain, m.link).Disabled(m.opening) })
			})
			return
		}
		m.item("pair", func() {
			setting(w.Connect, w.ConnectSub, func() {
				button(t.PasteLink, nil, plain, func() {
					if link := readCopy(); pair.IsLink(link) {
						m.pairWith(link)
					} else {
						m.meeting.Set(meeting{at: "ask"})
					}
				})
			})
		})
		line()
		m.item("let", func() {
			setting(w.Let, w.LetSub, func() { button(w.Show, nil, plain, m.link).Disabled(m.opening) })
		})
	})
}

// pairedMac is a paired Mac as this one keeps it.
func (m *Model) pairedMac(key string) pair.Phone {
	return find(m.phones.Get().Phones, func(p pair.Phone) bool { return key != "" && p.Key == key && p.Mac })
}

// mayHere says what a paired Mac may do on this one, and since when.
func (m *Model) mayHere(key string) string {
	p, t := m.pairedMac(key), m.T.Macs
	switch {
	case p.Key == "":
		return ""
	case p.All():
		return t.AllOn(m.ago(p.Agreed)())
	}
	return t.AllOff
}

// letButton lets a paired Mac do everything here, or no longer. Taking it back
// needs no question.
func (m *Model) letButton(key, name string) {
	t := m.T.Macs
	ui.DynamicOn(func() pair.Phone { p := m.pairedMac(key); return pair.Phone{Key: p.Key, Mac: p.Mac, Scope: p.Scope} }, func(p pair.Phone) {
		switch {
		case p.Key == "":
		case p.All():
			button(t.AllBack, nil, bare, func() { m.carry(func() error { return m.Phones.Let(key, false) }) }).Label(t.AllBack + " " + name)
		default:
			button(t.AllLet, nil, plain, func() { m.letting.Set(pair.Phone{Key: key, Name: name}) }).Label(t.AllLet + " " + name)
		}
	})
}

// letDialog asks whether a paired Mac may see and do everything on this one. It
// is only ever answered here: not in Lark, on the tab or by a command.
func (m *Model) letDialog() {
	if m.Phones == nil {
		return
	}
	t := m.T.Macs
	answered := ""
	ui.DialogFor(m.letting, func(p pair.Phone, panel ui.Element) {
		title := t.AllAsk(p.Name)
		panel.Label(title).Style(s.Width(440), s.Padding(24), s.Gap(8), s.Radius(14))
		ui.Text(title).Style(s.FontSize(16), s.FontWeight(s.Semibold), s.LineHeight(1.45))
		ui.Text(t.AllSub).Style(normal, s.TextColor(s.Palette.TextMuted))
		ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(12, 0, 0, 0)).Children(func() {
			button(m.T.Cancel, nil, plain, func() { m.letting.Set(pair.Phone{}) }).Focus() // Return never lets one in
			button(m.T.Allow, nil, primary, func() {
				answered = p.Key
				m.letting.Set(pair.Phone{})
				m.carry(func() error { return m.Phones.Let(p.Key, true) })
			})
		})
	})
	ui.Watch(func() string { return m.letting.Get().Key }, func(now, was string) {
		if was != "" && now == "" && answered != was {
			go m.Phones.NotNow(was)
		}
		answered = ""
	})
}

func (m *Model) device(icon *ui.SVG, name, how func() string, control func()) {
	ui.Row().Style(row).Children(func() {
		glyph(icon, toneQuiet, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(name).Style(strong, oneLine)
			ui.Text(how).Style(small)
		})
		control()
	})
}

// carry does something slow about the devices, and says when it fails.
func (m *Model) carry(do func() error) {
	go func() {
		if err := do(); err != nil {
			m.post(func() { m.fail(err) })
		}
	}()
}

// pairWith connects the Mac behind a link, with a yes on both sides.
func (m *Model) pairWith(link string) {
	if !pair.IsLink(link) {
		m.say(ui.Toast{Title: m.T.NotALink, Type: "error"})
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	sure := make(chan struct{})
	m.met, m.sure = cancel, sure
	m.meeting.Set(meeting{at: "wait"})
	go func() {
		err := m.Macs.Pair(ctx, link, func(code string) {
			m.post(func() {
				if ctx.Err() == nil {
					m.meeting.Set(meeting{"code", code})
				}
			})
		}, sure)
		m.post(func() {
			if ctx.Err() != nil {
				return // given up here
			}
			m.meeting.Set(meeting{})
			t := m.T.Macs
			switch {
			case err == nil:
				list := m.others.Peek()
				if len(list) > 0 {
					m.say(ui.Toast{Title: t.Paired(list[len(list)-1].Called())})
					m.joined = list[len(list)-1].ID
					m.offerBack()
				}
			case errors.Is(err, pair.ErrRefused):
				m.say(ui.Toast{Title: t.Refused, Type: "error"})
			case errors.Is(err, pair.ErrSelf):
				m.say(ui.Toast{Title: t.Self, Type: "error"})
			case errors.Is(err, pair.ErrVersion):
				m.say(ui.Toast{Title: t.Old, Type: "error"})
			default:
				log.Println("macs:", err)
				m.say(ui.Toast{Title: t.NoReply, Type: "error"})
			}
		})
	}()
}

// macDialogs are the windows for connecting a Mac and for its name.
func (m *Model) macDialogs() {
	m.reliefDialog()
	if m.Macs == nil {
		return
	}
	t := m.T
	w := t.Macs
	ui.DialogFor(m.meeting, func(x meeting, panel ui.Element) {
		panel.Label(w.Connect).Style(s.Width(420), s.Padding(24), s.Radius(14))
		shut := func() { m.meeting.Set(meeting{}) }
		ui.Column().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
			quietly := func(text string) {
				ui.Text(text).Style(normal, s.TextAlign(s.Center), s.TextColor(s.Palette.TextMuted))
			}
			buttons := func(fn func()) { ui.Row().Style(s.Gap(8), s.Margin(12, 0, 0, 0)).Children(fn) }
			switch x.at {
			case "ask":
				ui.Text(w.Connect).Style(heading)
				quietly(w.ConnectSub)
				buttons(func() {
					button(t.Cancel, nil, plain, shut)
					button(t.PasteLink, nil, primary, func() { m.pairWith(readCopy()) })
				})
			case "wait", "sure":
				ui.Spinner().Style(s.Width(24), s.Height(24))
				quietly(map[string]string{"wait": t.Connecting, "sure": w.Waiting}[x.at])
				if x.code != "" {
					number(x.code)
				}
				buttons(func() { button(t.Cancel, nil, plain, shut) })
			case "code":
				ui.Text(w.Ours).Style(heading, s.TextAlign(s.Center))
				number(x.code)
				quietly(w.OursSub)
				buttons(func() {
					button(t.Cancel, nil, plain, shut).Focus() // Return never connects
					button(w.Match, nil, primary, func() {
						close(m.sure)
						m.meeting.Set(meeting{"sure", x.code})
					})
				})
			}
		})
	})
	// Closed in any way, nothing is connected any more.
	ui.Watch(func() bool { return m.meeting.Get().at != "" }, func(open, was bool) {
		if was && !open && m.met != nil {
			m.met()
			m.met = nil
		}
	})
	ui.DialogFor(m.renaming, func(x renamed, panel ui.Element) {
		panel.Label(w.Rename).Style(s.Width(360), s.Padding(24), s.Radius(14))
		name := ui.NewSignal(x.name)
		save := func() {
			m.renaming.Set(renamed{})
			m.carry(func() error {
				if x.id == "" {
					return m.Phones.Rename(name.Peek())
				}
				return m.Macs.Rename(x.id, name.Peek())
			})
		}
		ui.Column().Style(s.Gap(12)).Children(func() {
			ui.Text(w.Rename).Style(heading)
			ui.TextInput(name).OnSubmit(save).Label(w.NewName).Style(s.Width(s.Fill), s.Height(32)).Focus()
			ui.Row().Style(s.Gap(8), s.Justify(s.End)).Children(func() {
				button(t.Cancel, nil, plain, func() { m.renaming.Set(renamed{}) })
				button(w.Save, nil, primary, save).Disabled(func() bool { return strings.TrimSpace(name.Get()) == "" })
			})
		})
	})
}
