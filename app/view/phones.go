package view

import (
	"context"
	"log"
	"time"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/skip2/go-qrcode"

	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/pair"
)

// Phones is the Mac's list of phones; see pair.Host.
type Phones interface {
	Status() pair.Status
	OpenLink(context.Context) error
	CloseLink()
	Answer(key string, yes bool) error
	Remove(key string) error
}

// Linked shows the list of phones anew. It may be called on any goroutine.
func (m *Model) Linked() {
	m.post(func() {
		x := m.Phones.Status()
		m.phones.Set(x)
		m.linking.Set(x.Link != "" || x.Asking != nil)
	})
}

func (m *Model) phoneSection() {
	if m.Phones == nil {
		return
	}
	t := m.T
	of := func() []pair.Phone { return m.phones.Get().Phones }
	section(t.PhoneSection, func() {
		setting(t.ConnectPhone, t.ConnectPhoneSub, func() {
			button(t.ShowCode, nil, plain, m.link).Disabled(m.opening)
		})
		ui.For(of, func(p pair.Phone) string { return p.Key }, func(p pair.Phone) {
			line()
			setting(p.Name, func() string {
				if m.phones.Get().Online[p.Key] {
					return t.Online
				}
				return t.PairedAgo(m.ago(p.Since)())
			}, func() {
				button(t.Remove, nil, danger, func() {
					go func() {
						if err := m.Phones.Remove(p.Key); err != nil {
							m.post(func() { m.fail(err) })
						}
					}()
				}).Label(t.Remove + " " + p.Name)
			})
		})
	})
}

func (m *Model) link() {
	m.opening.Set(true)
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		err := m.Phones.OpenLink(ctx)
		m.post(func() {
			m.opening.Set(false)
			if err != nil {
				log.Println("phones:", err)
				m.say(ui.Toast{Title: m.T.PhoneTrouble, Type: "error"})
			}
		})
	}()
}

// pairing is the code for a new phone, and then the question about it.
func (m *Model) pairing() {
	if m.Phones == nil {
		return
	}
	t := m.T
	type shown struct{ link, key, name, code string }
	now := func() shown {
		x := m.phones.Get()
		if a := x.Asking; a != nil {
			return shown{key: a.Key, name: a.Name, code: a.Code}
		}
		return shown{link: x.Link}
	}
	ui.Dialog(m.linking, func(panel ui.Element) {
		panel.Label(t.ConnectPhone).Style(s.Width(400), s.Padding(24), s.Radius(14))
		ui.DynamicOn(now, func(x shown) {
			ui.Column().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				if x.key == "" {
					ui.Text(t.ScanTitle).Style(heading)
					code(x.link, 264)
					ui.Text(t.ScanSub).Style(small, s.TextAlign(s.Center))
					ui.Row().Style(s.Gap(8), s.Margin(12, 0, 0, 0)).Children(func() {
						button(t.CopyLink, icons.Copy, plain, func() {
							mygo.Clipboard.WriteText(x.link)
							m.say(ui.Toast{Title: t.LinkCopied})
						})
						button(t.Cancel, nil, plain, func() { m.linking.Set(false) }).Focus()
					})
					return
				}
				ui.Text(t.AsksToPair(x.name)).Style(heading, s.TextAlign(s.Center))
				number(x.code)
				ui.Text(t.SameCode).Style(normal, s.TextAlign(s.Center), s.TextColor(s.Palette.TextMuted))
				answer := func(yes bool) func() {
					return func() {
						go func() {
							if err := m.Phones.Answer(x.key, yes); err != nil {
								m.post(func() { m.fail(err) })
							}
						}()
					}
				}
				ui.Row().Style(s.Gap(8), s.Margin(12, 0, 0, 0)).Children(func() {
					button(t.TurnAway, nil, plain, answer(false)).Focus() // Return never lets one in
					button(t.Allow, nil, primary, answer(true))
				})
			})
		})
	})
	// Closed in any way, no phone can ask any more.
	ui.Watch(m.linking.Get, func(open, was bool) {
		if was && !open {
			go m.Phones.CloseLink()
		}
	})
}

// number is a code to compare, in two halves.
func number(code string) {
	if len(code) == 6 {
		code = code[:3] + " " + code[3:]
	}
	ui.Text(code).Style(s.FontSize(40), s.FontWeight(s.Semibold), s.LineHeight(1.6), digits, s.NoWrap(true))
}

// code is a QR code, dark on light in every theme, as scanners want it.
func code(text string, size float32) {
	q, err := qrcode.New(text, qrcode.Low)
	if err != nil {
		return
	}
	dots := q.Bitmap()
	ui.Box().Label("QR").Style(s.Width(size), s.Height(size), s.Margin(8, 0), s.NoShrink(true)).Draw(func(p *ui.Painter, r ui.Rect) {
		p.Fill(r, s.RGB(255, 255, 255), 10)
		n := float32(len(dots))
		side := r.W / n
		for y, row := range dots {
			for x := 0; x < len(row); x++ {
				from := x
				for x < len(row) && row[x] {
					x++
				}
				if x > from {
					p.Fill(ui.Rect{X: r.X + float32(from)*side, Y: r.Y + float32(y)*side, W: float32(x-from) * side, H: side + 0.2}, s.RGB(0, 0, 0), 0)
				}
			}
		}
	})
}
