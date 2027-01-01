package view

import (
	"context"
	"errors"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// goingBack is a sign-in to a chat app from this phone, which signed for it. The
// Mac goes on with it while the user is in another app.
type goingBack struct {
	app  desk.App
	now  *ui.Signal[desk.Joined]
	over chan struct{} // closed when nobody looks any more
	done bool          // nothing is left to stop
}

func (m *Model) goBack(app desk.App) {
	x := &goingBack{app: app, now: ui.NewSignalFunc(desk.Joined{}, nil), over: make(chan struct{})}
	m.renewing.Set(x)
	svc := m.seals()
	if svc == nil {
		return
	}
	go func() {
		for {
			got, err := svc.Back(context.Background(), app, false)
			end := errors.Is(err, desk.ErrGone) || err == nil && (got.Done || got.Next != "wait")
			m.post(func() {
				if m.renewing.Peek() != x {
					return
				}
				switch {
				case errors.Is(err, desk.ErrGone):
					x.done = true
					x.now.Set(desk.Joined{Next: "again", Text: m.T.Back.Gone})
				case err != nil: // the connection may come back
				case got.Done:
					x.done = true
					m.renewing.Set(nil)
					m.say(ui.Toast{Title: m.T.Back.Done(m.appPlain(app))})
				default:
					x.now.Set(got)
				}
			})
			if end {
				return
			}
			select {
			case <-x.over:
				return
			case <-time.After(stepEvery):
			}
		}
	}()
}

func (m *Model) backDialog() {
	ui.DialogFor(m.renewing, func(x *goingBack, panel ui.Element) {
		t := m.T.Back
		title := t.Button(m.appPlain(x.app))
		panel.Label(title).Style(s.Width(358), s.MaxHeight(s.Fill), s.Padding(20), s.Gap(12), s.Radius(14))
		shut := func() { m.renewing.Set(nil) }
		ui.Text(title).Style(heading)
		// Asked for every two seconds: only what changed is drawn anew.
		type shown struct{ next, text, code, url, label string }
		ui.DynamicOn(func() shown {
			j := x.now.Get()
			k := shown{next: j.Next, text: j.Text, code: j.Code}
			if opens(j.Link) {
				k.url, k.label = j.Link.URL, j.Link.Label
			}
			return k
		}, func(k shown) {
			if k.next != "again" && k.code == "" && k.url == "" {
				ui.Row().Style(s.Gap(10), s.Align(s.Center), s.Margin(8, 0)).Children(func() {
					ui.Spinner().Style(s.Width(16), s.Height(16), s.NoShrink(true))
					ui.Text(k.text).Style(normal, s.Grow(1), s.MinWidth(0))
				})
				ui.Row().Style(s.Justify(s.End)).Children(func() { button(m.T.Cancel, nil, plain, shut).Focus() })
				return
			}
			ui.Text(k.text).Style(normal, s.TextColor(s.Palette.TextMuted))
			if k.code != "" {
				ui.Row().Style(s.Gap(10), s.Align(s.Center), s.Justify(s.Center)).Children(func() {
					ui.Text(k.code).Style(s.FontSize(26), s.FontWeight(s.Semibold), s.LineHeight(1.6), digits, s.NoWrap(true)).Selectable()
					button(t.Copy, nil, plain, func() { clip(k.code) })
				})
			}
			ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(4, 0, 0, 0)).Children(func() {
				button(m.T.Cancel, nil, plain, shut).Focus()
				switch {
				case k.next == "again": // every try takes a face or finger
					button(t.Yes, nil, primary, func() {
						shut()
						m.agreeHere(desk.BackAsk(x.app), false)
					})
				case k.url != "":
					button(k.label, icons.ExternalLink, primary, func() { openPage(k.url) })
				}
			})
		})
	})
	ui.Watch(m.renewing.Get, func(now, was *goingBack) {
		if was == nil || now == was {
			return
		}
		close(was.over)
		if svc := m.seals(); svc != nil && !was.done {
			go func() { _, _ = svc.Back(context.Background(), was.app, true) }()
		}
	})
}
