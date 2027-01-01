package view

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/mobile"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/pair"
)

// Remote is what a phone does about the Mac it belongs to.
type Remote struct {
	// Scan starts the camera and returns what shows its picture. Found is
	// called on the main thread with every code.
	Scan func(found func(string)) (show, stop func(), err error)
	Pair func(ctx context.Context, link string, code func(string)) error
	// Forget unpairs, and Changed connects anew to the Mac there is now.
	Forget  func() error
	Changed func()
	Mac     func() string
	// Try makes up a Mac, to look around without one.
	Try func() desk.Service
}

// joining is where the pairing stands.
type joining struct {
	at   string // "", scan, wait or code
	code string
}

var phonePages = []string{pageHome, pageDaily, pageAssist, pageChats, pageSettings}

// tabs are those that the Mac knows, or that can be shown without it.
func (m *Model) tabs() []string {
	return slices.DeleteFunc(slices.Clone(phonePages), func(p string) bool { return p == pageAssist && !m.talks() || !m.fits(p) })
}

// Waiting is what cannot go on without the user, for places outside the app.
type Waiting struct {
	IDs, Names []string
	At         time.Time // when the Mac said so, to the minute
}

func (w Waiting) Equal(o Waiting) bool { return slices.Equal(w.IDs, o.IDs) && w.At.Equal(o.At) }

// Waiting is false when nobody knows, as while the Mac cannot be reached: then
// what was said last stands.
func (m *Model) Waiting() (w Waiting, ok bool) {
	if m.phase.Get() != ready {
		return w, m.phase.Get() == failed && m.fault.Get() == desk.Unpaired
	}
	x := m.snap.Get()
	w.At = x.Checked.Truncate(time.Minute)
	for _, a := range x.Asks {
		if waits(a) {
			w.IDs, w.Names = append(w.IDs, a.ID), append(w.Names, a.From)
		}
	}
	return w, true
}

// WaitingTitle says how many wait, in the app's language.
func (m *Model) WaitingTitle(n int) string {
	m.spoken.Get()
	return m.T.Island.Wait(n)
}

// Phone is the app's window on a phone. ForPhone comes first.
func (m *Model) Phone(r Remote) {
	m.remote = r
	c := ui.Current()
	light, dark := themes()
	light.FontSize, dark.FontSize = 16, 16
	c.SetThemes(light, dark)
	m.say = func(t ui.Toast) { c.AddToast(t) }
	c.Root().Style(s.Background(pageColor))
	m.watchAloud()
	m.backKeys()
	at := func() int { return max(0, slices.Index(m.tabs(), m.page.Get())) }
	tab := ui.NewSignal(ui.Untrack(at))
	ui.Watch(tab.Get, func(i, _ int) {
		if i != ui.Untrack(at) {
			m.Visit(ui.Untrack(m.tabs)[i])
		}
	})
	ui.Watch(at, func(i, _ int) { tab.Set(i) })
	ui.DynamicOn(m.spoken.Get, func(string) {
		t := m.T
		ui.Column().Style(s.Width(s.Fill), s.Height(s.Fill)).Children(func() {
			ui.DynamicOn(m.phase.Get, func(p phase) {
				switch p {
				case loading:
					ui.Column().Label(t.Connecting).Style(s.Grow(1), s.Align(s.Center), s.Justify(s.Center), s.Gap(12)).Children(func() {
						ui.Spinner().Style(s.Width(24), s.Height(24))
						ui.Text(t.Connecting).Style(normal, s.TextColor(s.Palette.TextMuted))
					})
				case failed:
					ui.DynamicOn(m.fault.Get, func(why desk.Fault) {
						if why == desk.Unpaired {
							m.join()
							return
						}
						// What it looked at last is there without the Mac.
						ui.Column().Style(s.Grow(1), s.MinHeight(0)).Children(func() {
							ui.DynamicOn(m.page.Get, func(page string) {
								if page == pageDaily {
									m.daily()
									return
								}
								if page == pageAssist && ui.Untrack(m.talks) {
									m.assist()
									return
								}
								if page == pageChats && m.KeptWaits != nil && !m.Demo {
									if list, at := m.KeptWaits.Load(); !at.IsZero() {
										m.keptWaits(list, at)
										return
									}
								}
								m.unreached(why)
							})
						})
						m.bar(tab)
					})
				default:
					if m.paired != nil {
						ui.Row().Style(s.Padding(6, 12, 6, 20), s.Gap(8), s.NoShrink(true), s.Background(quiet)).Children(func() {
							ui.Text(t.Demo).Style(small, s.Grow(1))
							button(t.LeaveDemo, nil, bare, m.leave)
						})
					}
					ui.Column().Style(s.Grow(1), s.MinHeight(0)).Children(func() {
						ui.DynamicOn(m.page.Get, func(page string) {
							switch page {
							case pageDaily:
								m.daily()
							case pageAssist:
								m.assist()
							case pageChats:
								m.chats()
							case pageSettings:
								m.settings()
							default:
								m.home()
							}
						})
					})
					m.bar(tab)
				}
			})
		})
		m.asking()
		m.tuneDialog()
		m.signInDialog()
		m.shareDialog()
		m.sealDialog()
		m.backDialog()
	})
}

func (m *Model) bar(tab *ui.Signal[int]) {
	item := func(label string, icon *ui.SVG) mobile.BarButton {
		return mobile.BarButton{Label: label, Icon: func(p *ui.Painter, r ui.Rect, c s.Color) { p.Icon(icon, r, c) }}
	}
	t := m.T
	all := map[string]mobile.BarButton{pageHome: item(t.Home, icons.House), pageDaily: item(t.Daily.Short, icons.BookOpen), pageAssist: item(t.Assist.Title, icons.Sparkles), pageChats: item(t.Chats, icons.MessagesSquare), pageSettings: item(t.Settings, icons.Settings)}
	ui.DynamicOn(m.talks, func(bool) {
		var show []mobile.BarButton
		for _, p := range ui.Untrack(m.tabs) {
			show = append(show, all[p])
		}
		mobile.BottomBar(tab, show...)
	})
}

// try shows the app with made-up data, until leave.
func (m *Model) try() { m.serve(m.remote.Try(), m.svc) }

func (m *Model) leave() { m.serve(m.paired, nil) }

func (m *Model) serve(svc, paired desk.Service) {
	m.quietAloud("", false)
	m.Stop()
	m.svc, m.paired, m.Demo = svc, paired, paired != nil
	m.day.Set(dayView{})
	m.outbox.Set(nil)
	m.question.Set(nil)
	m.phase.Set(loading)
	m.Visit(pageHome)
	m.Start()
}

// Invite takes a link that was opened outside of the app. It may come before
// there is anything to see.
func (m *Model) Invite(link string) {
	m.post(func() {
		if m.paired != nil {
			m.leave()
		}
		if m.remote.Mac != nil && m.phase.Peek() != loading && m.fault.Peek() != desk.Unpaired {
			m.say(ui.Toast{Title: m.T.AlreadyPaired(m.remote.Mac())})
			return
		}
		m.invited.Set(link)
	})
}

func (m *Model) unreached(why desk.Fault) {
	w, known := m.T.Failures[why]
	if !known || why == desk.Silent {
		w = m.T.Failures[desk.Far]
	}
	nothing(icons.Unplug, w.Title, w.Body, func() {
		ui.Column().Style(s.Gap(10), s.Align(s.Center)).Children(func() {
			button(w.Fix, icons.RefreshCw, primary, m.Reload)
			if why == desk.Far {
				button(m.T.PairAgain, nil, bare, m.unpair)
			}
		})
	})
}

func (m *Model) unpair() {
	if err := m.remote.Forget(); err != nil {
		m.fail(err)
		return
	}
	if m.Kept != nil {
		m.Kept.Clear()
	}
	if m.KeptWaits != nil {
		m.KeptWaits.Clear()
	}
	if m.KeptTalk != nil {
		m.KeptTalk.Clear()
	}
	m.outbox.Set(nil)
	m.saying.Set("")
	m.day.Set(dayView{})
	m.Visit(pageHome)
	m.remote.Changed()
}

func (m *Model) macSection() {
	t := m.T
	if m.paired != nil {
		return // there is none
	}
	section(t.MacSection, func() {
		m.item("pair", func() {
			setting(m.remote.Mac(), t.UnpairSub, func() { button(t.Unpair, nil, danger, m.unpair) })
		})
	})
}

// join pairs the phone: a code from the Mac's screen, and then a number that
// both of them show.
func (m *Model) join() {
	t := m.T
	now := ui.NewSignal(joining{})
	ctx, cancel := context.WithCancel(context.Background())
	var show, stop func()
	halt := func() {
		if stop != nil {
			stop()
			stop = nil
		}
	}
	ui.OnCleanup(func() { cancel(); halt() })
	take := func(link string) {
		if now.Peek().at == "wait" || now.Peek().at == "code" {
			return
		}
		if !pair.IsLink(link) {
			m.say(ui.Toast{Title: t.NotALink, Type: "error"})
			return
		}
		halt()
		now.Set(joining{at: "wait"})
		go func() {
			err := m.remote.Pair(ctx, link, func(code string) { m.post(func() { now.Set(joining{"code", code}) }) })
			m.post(func() {
				if ctx.Err() != nil {
					return
				}
				now.Set(joining{})
				switch {
				case err == nil:
					m.remote.Changed()
				case errors.Is(err, pair.ErrRefused):
					m.say(ui.Toast{Title: t.TurnedAway, Type: "error"})
				default:
					m.say(ui.Toast{Title: t.NoAnswer, Type: "error"})
				}
			})
		}()
	}
	invited := func(link string) {
		if link != "" {
			m.post(func() { // not while the page is being made
				m.invited.Set("")
				take(link)
			})
		}
	}
	invited(m.invited.Peek())
	ui.Watch(m.invited.Get, func(link, _ string) { invited(link) })
	ui.DynamicOn(now.Get, func(x joining) {
		switch x.at {
		case "scan":
			ui.Column().Style(s.Grow(1), s.MinHeight(0), s.Padding(16), s.Gap(16), s.Align(s.Center)).Children(func() {
				ui.Text(t.ScanCode).Style(heading)
				ui.Box().Style(s.Width(s.Fill), s.Grow(1), s.MinHeight(0), s.Radius(20), s.Overflow(s.Clip), s.Background(quiet)).Children(show)
				button(t.Cancel, nil, plain, func() { halt(); now.Set(joining{}) })
			})
		case "wait":
			nothing(icons.Smartphone, t.Connecting, "", func() { ui.Spinner().Style(s.Width(22), s.Height(22)) })
		case "code":
			ui.Column().Style(s.Grow(1), s.Align(s.Center), s.Justify(s.Center), s.Gap(10), s.Padding(24)).Children(func() {
				ui.Text(t.CompareTitle).Style(display)
				number(x.code)
				ui.Text(t.CompareSub).Style(normal, s.TextAlign(s.Center), s.TextColor(s.Palette.TextMuted))
			})
		default:
			w := t.Failures[desk.Unpaired]
			ui.Row().Style(s.Padding(8, 12), s.Justify(s.End), s.NoShrink(true)).Children(func() { m.tongue() })
			ui.Column().Style(s.Grow(1), s.Align(s.Center), s.Justify(s.Center), s.Gap(10), s.Padding(24)).Children(func() {
				ui.Image(icons.Fox).Style(s.Width(88), s.Height(88))
				ui.Text(w.Title).Style(display)
				ui.Text(w.Body).Style(normal, s.TextAlign(s.Center), s.TextColor(s.Palette.TextMuted))
				ui.Column().Style(s.Gap(10), s.Margin(16, 0, 0, 0), s.Align(s.Center)).Children(func() {
					button(w.Fix, icons.Smartphone, primary, func() {
						var err error
						if show, stop, err = m.remote.Scan(func(text string) {
							if pair.IsLink(text) { // other codes may be in view
								take(text)
							}
						}); err != nil {
							m.say(ui.Toast{Title: t.NoCamera, Type: "error"})
							return
						}
						now.Set(joining{at: "scan"})
					})
					button(t.PasteLink, nil, bare, func() { take(mygo.Clipboard.ReadText()) })
					if m.remote.Try != nil {
						button(t.TryDemo, icons.Eye, plain, m.try)
					}
				})
				ui.Row().Style(s.Gap(4), s.Margin(20, 0, 0, 0), s.Justify(s.Center), s.Wrap(true)).Children(func() {
					button(t.GetMac, nil, bare, func() { m.website("") })
					button(t.Privacy, nil, bare, func() { m.website("privacy/") })
				})
			})
		}
	})
}
