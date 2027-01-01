package view

import (
	"cmp"
	"context"
	"errors"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
)

// sharing is the question before a yes to a kind of work.
type sharing struct {
	ask   desk.Ask
	work  *ui.Signal[string]
	days  *ui.Signal[int]
	wrong *ui.Signal[string] // why it was not agreed to, and can be tried again
	busy  *ui.Signal[bool]
	slip  *desk.Slip // what a phone signs
}

// canShare: at the Mac itself, or on a phone that proves who holds it.
func (m *Model) canShare(a desk.Ask) bool {
	return a.Same.Text != "" && (!m.afar() || m.seals() != nil)
}

func (m *Model) shareThis(a desk.Ask) {
	if m.seals() != nil {
		m.agreeHere(a.ID, true)
		return
	}
	m.sharing.Set(shares(a))
}

func shares(a desk.Ask) *sharing {
	return &sharing{ask: a, work: ui.NewSignal(a.Same.Text), days: ui.NewSignal(0), wrong: ui.NewSignal(""), busy: ui.NewSignal(false)}
}

// shareUntil is the end of today, or of the third or seventh day.
func shareUntil(now time.Time, choice int) time.Time {
	y, mo, d := now.Date()
	return time.Date(y, mo, d+[]int{1, 3, 7}[choice], 0, 0, 0, 0, now.Location())
}

func (m *Model) shareDialog() {
	ui.DialogFor(m.sharing, func(x *sharing, panel ui.Element) {
		t := m.T.Same
		width, pad := float32(480), float32(24)
		if onPhone {
			width, pad = 358, 20
		}
		panel.Label(t.Title).Style(s.Width(width), s.MaxHeight(s.Fill), s.Padding(pad), s.Radius(14))
		shut := func() { m.sharing.Set(nil) }
		written := func() string { return strings.TrimSpace(x.work.Get()) }
		body := func() {
			ui.Text(t.Title).Style(heading)
			ui.Text(t.Sub).Style(normal, s.TextColor(s.Palette.TextMuted))
			ui.Column().Style(s.Gap(4)).Children(func() {
				ui.Text(t.Project).Style(small)
				ui.Text(x.ask.Same.Project).Style(strong)
			})
			ui.Column().Style(s.Gap(4)).Children(func() {
				ui.Text(t.Work).Style(small)
				ui.TextArea(x.work).Lines(2, 6).Label(t.Work).Style(s.Width(s.Fill), s.MinHeight(0), s.FontSize(13))
			})
			when := ui.Row().Style(s.Gap(10), s.Align(s.Center))
			if onPhone { // no room beside each other
				when = ui.Column().Style(s.Gap(6))
			}
			when.Children(func() {
				ui.Segmented(x.days, t.Days[:]...).Label(t.Title)
				ui.Text(func() string { return m.T.Allowed.Until(m.dayTime(shareUntil(time.Now(), x.days.Get()))) }).Style(small)
			})
			ui.Column().Style(s.Gap(4)).Children(func() {
				ui.Text(t.Now).Style(small)
				now := func() { ui.Text(x.ask.Text).Style(normal).Selectable() }
				if onPhone { // all of it scrolls there
					ui.Column().Style(s.Padding(10, 12), s.Radius(10), s.Background(quiet)).Children(now)
				} else {
					ui.ScrollView().Style(s.MaxHeight(180), s.Padding(10, 12), s.Radius(10), s.Background(quiet)).Children(now)
				}
			})
			ui.Show(func() bool { return x.wrong.Get() != "" }, func() { ui.Text(x.wrong.Get).Style(small, s.TextColor(red)) })
			ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(4, 0, 0, 0)).Children(func() {
				// Return never agrees by itself: the yes takes a move first.
				button(m.T.Cancel, nil, plain, shut).Focus()
				button(t.Yes, nil, primary, func() { m.share(x) }).Disabled(func() bool { return x.busy.Get() || written() == "" })
			})
		}
		if onPhone {
			ui.ScrollView().Style(s.MinHeight(0)).Children(func() { ui.Column().Style(s.Gap(12)).Children(body) })
		} else {
			ui.Column().Style(s.Gap(12)).Children(body)
		}
	})
}

// shareAgain is after a phone signed for work that nobody can agree to in
// general. What it signed is used up, so the Mac writes it down anew.
func (m *Model) shareAgain(x *sharing) {
	seals := m.seals()
	go func() {
		slip, err := seals.Slip(context.Background(), x.ask.ID)
		m.post(func() {
			if m.sharing.Peek() != x {
				return
			}
			if err != nil || slip.Same == nil {
				m.sharing.Set(nil)
				m.fail(cmp.Or(err, desk.ErrGone))
				return
			}
			next := shares(slip.Asks())
			next.slip = &slip
			next.work.Set(x.work.Peek())
			next.days.Set(x.days.Peek())
			next.wrong.Set(m.T.Same.Never)
			m.sharing.Set(next)
		})
	}()
}

func (m *Model) share(x *sharing) {
	work, until := strings.TrimSpace(x.work.Peek()), shareUntil(time.Now(), x.days.Peek())
	x.busy.Set(true)
	x.wrong.Set("")
	seals, why := m.seals(), upper(m.T.Same.Prove(x.ask.Same.Project, work))
	go func() {
		var err error
		if x.slip != nil {
			err = seals.Sign(context.Background(), *x.slip, desk.ForSame(work, until), why)
		} else {
			err = m.svc.Share(context.Background(), x.ask, work, until)
		}
		m.post(func() {
			x.busy.Set(false)
			switch {
			case x.slip != nil && errors.Is(err, desk.ErrNever):
				m.shareAgain(x)
				return
			case x.slip != nil && errors.Is(err, desk.ErrNotOwner):
				x.wrong.Set(m.T.Seal.NotYou)
				return
			case x.slip != nil && errors.Is(err, desk.ErrSealGone): // another face or finger since
				m.sharing.Set(nil)
				m.agreeHere(x.ask.ID, true)
				return
			case errors.Is(err, desk.ErrNever):
				x.wrong.Set(m.T.Same.Never)
				return
			case errors.Is(err, desk.ErrNotOwner):
				x.wrong.Set(m.T.Same.NotYou)
				return
			}
			m.sharing.Set(nil)
			if err != nil {
				m.fail(err)
				return
			}
			m.say(ui.Toast{Title: m.T.Same.Done})
		})
	}()
}
