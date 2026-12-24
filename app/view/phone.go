package view

import (
	"context"
	"errors"
	"slices"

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
}

// joining is where the pairing stands.
type joining struct {
	at   string // "", scan, wait or code
	code string
}

var phonePages = []string{pageHome, pageChats, pageSettings}

// Phone is the app's window on a phone. ForPhone comes first.
func (m *Model) Phone(r Remote) {
	m.remote = r
	c := ui.Current()
	light, dark := themes()
	light.FontSize, dark.FontSize = 16, 16
	c.SetThemes(light, dark)
	m.say = func(t ui.Toast) { c.AddToast(t) }
	c.Root().Style(s.Background(pageColor))
	tab := ui.NewSignal(0)
	ui.Watch(tab.Get, func(i, _ int) { m.Go(phonePages[i]) })
	ui.Watch(m.page.Get, func(p, _ string) { tab.Set(max(0, slices.Index(phonePages, p))) })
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
						m.unreached(why)
					})
				default:
					ui.Column().Style(s.Grow(1), s.MinHeight(0)).Children(func() {
						ui.DynamicOn(m.page.Get, func(page string) {
							switch page {
							case pageChats:
								m.chats()
							case pageSettings:
								m.settings()
							default:
								m.home()
							}
						})
					})
					item := func(label string, icon *ui.SVG) mobile.BarButton {
						return mobile.BarButton{Label: label, Icon: func(p *ui.Painter, r ui.Rect, c s.Color) { p.Icon(icon, r, c) }}
					}
					mobile.BottomBar(tab, item(t.Home, icons.House), item(t.Chats, icons.MessagesSquare), item(t.Settings, icons.Settings))
				}
			})
		})
		m.asking()
	})
}

// Invite takes a link that was opened outside of the app. It may come before
// there is anything to see.
func (m *Model) Invite(link string) {
	m.post(func() {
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
	m.Go(pageHome)
	m.remote.Changed()
}

func (m *Model) macSection() {
	t := m.T
	section(t.MacSection, func() {
		setting(m.remote.Mac(), t.UnpairSub, func() { button(t.Unpair, nil, danger, m.unpair) })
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
				})
			})
		}
	})
}
