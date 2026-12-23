package view

import (
	"fmt"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

type trusted struct {
	id, name string
	group    bool
}

// pair is a switch's two actions.
func (m *Model) pair(on, off desk.Verb, app desk.App) func(bool) {
	return func(v bool) {
		if v {
			m.Do(desk.Action{Do: on, App: app})
		} else {
			m.Do(desk.Action{Do: off, App: app})
		}
	}
}

func (m *Model) settings() {
	t := m.T
	at := m.snap.Get
	column(t.Settings, nil)
	sheet(func() {
		section(t.TrustSection, func() {
			setting(t.TrustAll, t.TrustAllSub, func() {
				m.toggle(t.TrustAll, func() bool { return at().TrustAll }, m.pair(desk.TrustAll, desk.DistrustAll, desk.Lark))
			})
			line()
			m.trustedList()
		})
		section(t.LearnSection, func() {
			setting(t.KeepLearning, func() string {
				l := at().Learning
				switch {
				case !l.On:
					return t.LearnOff
				case l.Total > 0:
					return t.Reading(l.Done, l.Total)
				}
				return t.Learned(m.ago(l.Last)())
			}, func() {
				m.toggle(t.KeepLearning, func() bool { return at().Learning.On }, m.pair(desk.Learn, desk.StopRead, desk.Lark))
			})
			ui.Show(func() bool { return at().Learning.Known > 0 }, func() {
				line()
				setting(t.ForgetAll, t.ForgetSub, func() { button(t.Forget, nil, danger, func() { m.Do(desk.Action{Do: desk.Forget}) }) })
			})
		})
		section(t.Look2, func() {
			ui.Row().Style(row).Children(func() {
				ui.Text(t.Appearance).Style(strong, s.Grow(1))
				ui.Segmented(m.Appearance, t.Appearances[:]...).Label(t.Appearance)
			})
			line()
			setting(t.Language, t.LanguageSub, func() { ui.Text("简体中文").Style(normal, s.TextColor(s.Palette.TextMuted)) })
		})
		section(t.About, func() {
			fact := func(name string, value func() string) {
				ui.Row().Style(row).Children(func() {
					ui.Text(name).Style(strong, s.Grow(1))
					ui.Text(value).Style(normal, digits, s.TextColor(s.Palette.TextMuted)).Selectable()
				})
			}
			fact(t.Version, func() string { return at().Version })
			line()
			fact(t.Running, func() string { return t.Since(at().Started) })
			line()
			fact(t.Health, func() string { return fmt.Sprintf("%.1f%%", at().Healthy*100) })
		})
		if m.Demo {
			ui.Text(t.Demo).Style(small, s.TextAlign(s.Center))
		}
	})
}

func (m *Model) trustedList() {
	t := m.T
	of := func() []trusted {
		x, out, seen := m.snap.Get(), []trusted(nil), map[string]bool{}
		for _, c := range x.Chats {
			if c.Trusted {
				out, seen[c.Name] = append(out, trusted{c.ID, c.Name, c.Scope == desk.Group}), true
			}
		}
		for _, c := range x.Contacts {
			if c.Trusted && !seen[c.Name] {
				out = append(out, trusted{c.ID, c.Name, false})
			}
		}
		return out
	}
	ui.Column().Style(s.Padding(12, 16), s.Gap(8)).Children(func() {
		ui.Text(t.TrustedList).Style(strong)
		ui.Row().Style(s.Wrap(true), s.Gap(8)).Children(func() {
			ui.For(of, func(x trusted) string { return x.id }, func(x trusted) {
				ui.Row().Style(s.Gap(6), s.Height(30), s.Padding(0, 2, 0, 5), s.Radius(15), s.Background(quiet), s.NoShrink(true)).Children(func() {
					face(x.name, x.group, 20)
					ui.Text(x.name).Style(s.FontSize(12), s.NoWrap(true))
					iconButton(icons.X, t.Remove+" "+x.name, func() { m.Do(desk.Action{Do: desk.Distrust, ID: x.id, Name: x.name}) }).
						Style(s.Width(24), s.Height(24), s.Radius(12))
				})
			})
			ui.Show(func() bool { return len(of()) == 0 }, func() { ui.Text(t.NobodyTrusted).Style(small) })
		})
	})
}
