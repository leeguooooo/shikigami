package view

import (
	"context"
	"errors"
	"slices"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
)

// entering is the question before a session signs in to a website.
type entering struct {
	ask    desk.Ask
	choice *ui.Signal[int]
	wrong  *ui.Signal[string]
	busy   *ui.Signal[bool]
	// slip is what a phone signs. Its request may also be one that signs in
	// nowhere.
	slip *desk.Slip
}

var siteChoices = [4]string{desk.SiteOnce, desk.SiteToday, desk.SiteAlways, desk.SiteProject}

// signIn shows the question. Where it cannot be agreed to, as on a phone or
// while another Mac is looked at, it says where.
func (m *Model) signIn(a desk.Ask) {
	if m.weighty(a) {
		m.agreeHere(a.ID, false)
		return
	}
	if !a.Site.Here || m.afar() {
		m.say(ui.Toast{Title: m.T.SignIn.OnMac})
		return
	}
	m.entering.Set(&entering{ask: a, choice: ui.NewSignal(0), wrong: ui.NewSignal(""), busy: ui.NewSignal(false)})
}

// signInButton is the one that agrees, or a line that says where to.
func (m *Model) signInButton(a desk.Ask) {
	if !m.weighty(a) && (!a.Site.Here || m.afar()) {
		ui.Text(m.T.SignIn.OnMac).Style(small, s.NoWrap(true))
		return
	}
	button(m.T.AgreeDots, nil, primary, func() { m.signIn(a) }).Disabled(m.locked)
}

func (m *Model) signInDialog() {
	ui.DialogFor(m.entering, func(x *entering, panel ui.Element) {
		t, at := m.T.SignIn, x.ask.Site
		title, yes, width, work := t.Title(at.Host), t.Yes, float32(500), at.Host == ""
		if work {
			title, yes = m.T.Seal.Work, m.T.Seal.Yes
		}
		if app := x.ask.Back; app != "" {
			title, yes = m.T.Back.Title(m.appPlain(app)), m.T.Back.Yes
		}
		if onPhone {
			width = 358
		}
		panel.Label(title).Style(s.Width(width), s.MaxHeight(s.Fill), s.Padding(24), s.Radius(14))
		fact := func(name string, lines ...string) {
			ui.Column().Style(s.Gap(3)).Children(func() {
				ui.Text(name).Style(small)
				ui.Text(lines[0]).Style(strong).Selectable()
				for _, l := range lines[1:] {
					ui.Text(l).Style(small, s.TextColor(amber))
				}
			})
		}
		ui.Column().Style(s.Gap(12)).Children(func() {
			ui.Text(title).Style(heading)
			if x.ask.Back != "" {
				ui.Text(m.T.Back.Sub).Style(normal, s.TextColor(s.Palette.TextMuted))
				m.enterRow(x, yes)
				return
			}
			if work {
				ui.Text(x.ask.From).Style(strong)
				ui.ScrollView().Style(s.MaxHeight(320), s.Padding(10, 12), s.Radius(10), s.Background(quiet)).Children(func() {
					ui.Text(x.ask.Text).Style(normal).Selectable()
				})
				m.enterRow(x, yes)
				return
			}
			site := []string{at.Host}
			if at.Frame != "" {
				site = append(site, t.Frame(at.Frame))
			}
			fact(t.Website, site...)
			fact(t.Account, at.Name)
			if at.Project != "" {
				fact(m.T.Same.Project, at.Project)
			}
			ui.Column().Style(s.Gap(4)).Children(func() {
				ui.Text(t.Asks).Style(small)
				ui.ScrollView().Style(s.MaxHeight(140), s.Padding(10, 12), s.Radius(10), s.Background(quiet)).Children(func() {
					ui.Text(at.Why).Style(normal).Selectable()
				})
			})
			switch {
			case at.Guarded:
				ui.Text(t.Guarded).Style(normal)
			case at.Project == "":
				ui.Text(t.NoFolder).Style(normal)
			case onPhone: // no room for them side by side
				ui.RadioGroup(func() {
					ui.Column().Style(s.Gap(10)).Children(func() {
						for i, c := range t.Choices {
							ui.Radio(x.choice, i, c)
						}
					})
				}).Label(title)
			default:
				ui.Segmented(x.choice, t.Choices[:]...).Label(title)
			}
			ui.Text(func() string {
				if i := x.choice.Get(); x.slip == nil || siteChoices[i] != desk.SiteProject {
					return t.Subs[i]
				}
				return m.T.Seal.Week
			}).Style(small)
			m.enterRow(x, yes)
		})
	})
}

// enterRow is the answer, and why there was none.
func (m *Model) enterRow(x *entering, yes string) {
	ui.Show(func() bool { return x.wrong.Get() != "" }, func() { ui.Text(x.wrong.Get).Style(small, s.TextColor(red)) })
	ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(4, 0, 0, 0)).Children(func() {
		button(m.T.Cancel, nil, plain, func() { m.entering.Set(nil) }).Focus()
		button(yes, nil, primary, func() { m.letIn(x) }).Disabled(func() bool { return x.busy.Get() })
	})
}

func (m *Model) letIn(x *entering) {
	choice, until := siteChoices[x.choice.Peek()], shareUntil(time.Now(), 0)
	x.busy.Set(true)
	x.wrong.Set("")
	seals, notYou, why := m.seals(), m.T.SignIn.NotYou, ""
	if x.slip != nil {
		notYou, why = m.T.Seal.NotYou, m.T.Seal.Agree(x.ask.From)
		if at := x.ask.Site; at.Host != "" {
			why = upper(m.T.SignIn.Prove(at.Host, at.Project, choice))
		}
		if app := x.ask.Back; app != "" {
			why = m.T.Back.Prove(m.appPlain(app))
		}
	}
	go func() {
		var err error
		if x.slip != nil {
			err = seals.Sign(context.Background(), *x.slip, choice, why)
		} else {
			err = m.svc.Enter(context.Background(), x.ask, choice, until)
		}
		m.post(func() {
			x.busy.Set(false)
			if errors.Is(err, desk.ErrNotOwner) {
				x.wrong.Set(notYou)
				return
			}
			m.entering.Set(nil)
			if errors.Is(err, desk.ErrSealGone) { // another face or finger since: register anew
				m.agreeHere(x.ask.ID, false)
				return
			}
			if err != nil {
				m.fail(err)
				return
			}
			if app := x.ask.Back; app != "" {
				m.goBack(app)
				return
			}
			done := m.T.SignIn.Done
			if x.ask.Site.Host == "" {
				done = m.T.Same.Done
			}
			m.say(ui.Toast{Title: done})
		})
	}()
}

// askOf finds a request.
func (m *Model) askOf(id string) (desk.Ask, bool) {
	a := find(m.snap.Peek().Asks, func(a desk.Ask) bool { return a.ID == id })
	return a, a.ID != ""
}

// signsIn finds a request to sign in.
func (m *Model) signsIn(id string) (desk.Ask, bool) {
	all := m.snap.Peek().Asks
	i := slices.IndexFunc(all, func(a desk.Ask) bool { return a.ID == id && a.Site.Host != "" })
	if i < 0 {
		return desk.Ask{}, false
	}
	return all[i], true
}
