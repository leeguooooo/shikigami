package view

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/pair"
)

// sealing is where the registering of this phone stands.
type sealing struct {
	at, code string        // "", wait or no
	then     func()        // what the user wanted to agree to
	over     chan struct{} // closed when nobody looks any more
}

// sealAsk is a phone that the Mac asks about.
type sealAsk struct{ key, name, code string }

const sealEvery = 2 * time.Second

// seals is what this phone agrees with, nil on a Mac or where it cannot.
func (m *Model) seals() desk.Seals {
	if x, ok := m.svc.(desk.Seals); ok && onPhone && x.CanSeal() {
		return x
	}
	return nil
}

// weighty: a phone agrees to it with a face or finger alone.
func (m *Model) weighty(a desk.Ask) bool {
	return m.seals() != nil && (a.Heavy || a.Site.Host != "")
}

// agreeHere shows what the Mac wrote down of a request, to be signed. A phone
// that the Mac does not know yet is registered first. All is for all work like it.
func (m *Model) agreeHere(id string, all bool) {
	x := m.seals()
	go func() {
		ctx := context.Background()
		on, err := x.Sealed(ctx)
		if err == nil && !on {
			m.post(func() { m.sealing.Set(&sealing{then: func() { m.agreeHere(id, all) }, over: make(chan struct{})}) })
			return
		}
		var slip desk.Slip
		if err == nil {
			slip, err = x.Slip(ctx, id)
		}
		m.post(func() {
			if app, back := strings.CutPrefix(id, desk.BackAsk("")); back && errors.Is(err, desk.ErrGone) {
				// It is signed in meanwhile, or the app on the Mac is from before this.
				m.say(ui.Toast{Title: m.T.Back.OnMac(m.appPlain(desk.App(app))), Timeout: 8 * time.Second})
				return
			}
			if err != nil {
				m.sealFail(err)
				return
			}
			m.sealOn.Set("on")
			if all {
				if slip.Same == nil {
					m.fail(desk.ErrGone)
					return
				}
				x := shares(slip.Asks())
				x.slip = &slip
				m.sharing.Set(x)
				return
			}
			m.entering.Set(&entering{ask: slip.Asks(), choice: ui.NewSignal(0), wrong: ui.NewSignal(""), busy: ui.NewSignal(false), slip: &slip})
		})
	}()
}

// sealOffer stands at a request that a tap still does for, until a phone is
// registered.
func (m *Model) sealOffer() {
	ui.Row().Style(s.Justify(s.End)).Children(func() {
		button(m.T.Seal.Offer, nil, bare, func() { m.sealing.Set(&sealing{over: make(chan struct{})}) }).Disabled(m.locked)
	})
}

func (m *Model) sealFail(err error) {
	t := m.T.Seal
	switch {
	case errors.Is(err, desk.ErrNoFace):
		m.say(ui.Toast{Title: t.NoFace, Timeout: 12 * time.Second})
	case errors.Is(err, desk.ErrMacOld):
		m.say(ui.Toast{Title: t.MacOld, Timeout: 12 * time.Second})
	default:
		m.fail(err)
	}
}

// register asks the Mac to take this phone, and waits for the user there.
func (m *Model) register(x *sealing) {
	svc := m.seals()
	if svc == nil {
		return
	}
	go func() {
		for first := true; ; first = false {
			state, code, err := svc.Seal(context.Background(), first)
			if err != nil && !first && !errors.Is(err, desk.ErrSealGone) { // the connection may come back
				state, err = "wait", nil
			}
			m.post(func() {
				if m.sealing.Peek() == nil || m.sealing.Peek().over != x.over {
					return
				}
				switch {
				case err != nil:
					m.sealing.Set(nil)
					m.sealFail(err)
				case state == "on":
					m.sealing.Set(nil)
					m.sealOn.Set("on")
					m.say(ui.Toast{Title: m.T.Seal.Done})
					if x.then != nil {
						x.then()
					}
				case state == "wait" && code == "": // as before
				case state != m.sealing.Peek().at || code != m.sealing.Peek().code:
					m.sealing.Set(&sealing{state, code, x.then, x.over})
				}
			})
			if err != nil || state != "wait" {
				return
			}
			select {
			case <-x.over:
				return
			case <-time.After(sealEvery):
			}
		}
	}()
}

// sealDialog is the registering on the phone.
func (m *Model) sealDialog() {
	t := m.T.Seal
	ui.DialogFor(m.sealing, func(x *sealing, panel ui.Element) {
		panel.Label(t.Title).Style(s.Width(358), s.MaxHeight(s.Fill), s.Padding(20), s.Radius(14))
		shut := func() { m.sealing.Set(nil) }
		if x.at == "wait" {
			ui.Column().Style(s.Gap(10), s.Align(s.Center)).Children(func() {
				ui.Text(t.Code).Style(heading, s.TextAlign(s.Center))
				ui.Text(x.code).Style(s.FontSize(28), s.FontWeight(s.Semibold), s.LineHeight(1.6), digits, s.NoWrap(true))
				ui.Text(t.CodeSub).Style(normal, s.TextAlign(s.Center), s.TextColor(s.Palette.TextMuted))
				button(m.T.Cancel, nil, plain, shut).Focus()
			})
			return
		}
		ui.ScrollView().Style(s.MinHeight(0)).Children(func() {
			ui.Column().Style(s.Gap(10)).Children(func() {
				ui.Text(t.Title).Style(heading)
				if x.at == "no" {
					ui.Text(t.No).Style(normal, s.TextColor(amber))
				}
				ui.Text(t.Sub).Style(normal, s.TextColor(s.Palette.TextMuted))
				ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(4, 0, 0, 0)).Children(func() {
					button(t.Later, nil, plain, shut).Focus()
					button(t.Start, nil, primary, func() { m.register(x) })
				})
			})
		})
	})
	ui.Watch(m.sealing.Get, func(now, was *sealing) {
		if was != nil && (now == nil || now.over != was.over) {
			close(was.over)
		}
	})
}

// sealSection says on the phone whether it can agree to what weighs, and is
// where it is registered.
func (m *Model) sealSection() {
	x, t := m.seals(), m.T.Seal
	if x == nil {
		return
	}
	go func() {
		on, err := x.Sealed(context.Background())
		m.post(func() {
			switch {
			case err != nil:
				m.sealOn.Set("")
			case on:
				m.sealOn.Set("on")
			default:
				m.sealOn.Set("off")
			}
		})
	}()
	plate(func() {
		m.item("seal", func() {
			setting(t.Row, func() string {
				if m.sealOn.Get() == "on" {
					return t.On
				}
				return t.Off
			}, func() {
				ui.Show(func() bool { return m.sealOn.Get() == "off" }, func() {
					button(t.Start, nil, plain, func() { m.sealing.Set(&sealing{over: make(chan struct{})}) }).Disabled(m.locked)
				})
			})
		})
	})
}

// sealedPhone is a paired phone as this Mac keeps it.
func (m *Model) sealedPhone(key string) bool {
	return slices.ContainsFunc(m.phones.Get().Phones, func(p pair.Phone) bool { return p.Key == key && p.Seal != "" })
}

// sealBack takes from a phone that it may agree. That needs no question.
func (m *Model) sealBack(key, name string) {
	ui.Show(func() bool { return m.sealedPhone(key) }, func() {
		button(m.T.Seal.Back, nil, bare, func() { m.carry(func() error { return m.Phones.Unseal(key) }) }).Label(m.T.Seal.Back + " " + name)
	})
}

// sealAsking is the question on the Mac.
func (m *Model) sealAsking() {
	if m.Phones == nil {
		return
	}
	t := m.T.Seal
	ui.DialogFor(m.sealAsk, func(x sealAsk, panel ui.Element) {
		title := t.Asks(x.name)
		panel.Label(title).Style(s.Width(440), s.Padding(24), s.Radius(14))
		ui.Column().Style(s.Gap(10)).Children(func() {
			ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				ui.Icon(icons.Smartphone).Style(s.Width(18), s.Height(18))
				ui.Text(title).Style(heading)
			})
			ui.Column().Style(s.Align(s.Center)).Children(func() {
				ui.Text(x.code).Style(s.FontSize(32), s.FontWeight(s.Semibold), s.LineHeight(1.6), digits, s.NoWrap(true)).Selectable()
				ui.Text(t.Same).Style(small)
			})
			ui.Text(t.AsksSub(x.name)).Style(normal, s.TextColor(s.Palette.TextMuted))
			ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(4, 0, 0, 0)).Children(func() {
				button(m.T.Cancel, nil, plain, func() { m.sealAsk.Set(sealAsk{}) }).Focus() // Return never lets one in
				button(m.T.Allow, nil, primary, func() {
					go func() {
						err := m.Phones.Seal(x.code, true)
						m.post(func() {
							if err != nil {
								m.fail(err)
							}
							if errors.Is(err, desk.ErrGone) {
								m.sealAsk.Set(sealAsk{})
							}
						})
					}()
				})
			})
		})
	})
	// Closed in any way it is a no. After a yes nothing waits for one.
	ui.Watch(m.sealAsk.Get, func(now, was sealAsk) {
		if was.code != "" && now.code != was.code {
			go func() { _ = m.Phones.Seal(was.code, false) }()
		}
	})
}

// upper is for a sentence that goes on after the app's name on a Mac, and stands
// alone on a phone.
func upper(t string) string {
	r, n := utf8.DecodeRuneInString(t)
	return string(unicode.ToUpper(r)) + t[n:]
}
