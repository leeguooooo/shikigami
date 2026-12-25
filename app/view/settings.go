package view

import (
	"github.com/egoist/mygo/i18n"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/words"
)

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
		if onPhone {
			m.macSection()
			m.lookSection()
			m.aboutSection()
			return
		}
		m.phoneSection()
		section(t.TrustSection, func() {
			ui.Show(func() bool { return at().Free != nil }, func() {
				setting(t.FreeHand, func() string {
					if f := at().Free; f != nil && f.On {
						return t.FreeDone(f.Done)
					}
					return t.FreeSub
				}, func() {
					m.toggle(t.FreeHand, func() bool { f := at().Free; return f != nil && f.On }, m.pair(desk.Free, desk.Unfree, desk.Lark))
				})
				line()
			})
			setting(t.TrustAll, t.TrustAllSub, func() {
				m.toggle(t.TrustAll, func() bool { return at().TrustAll }, m.pair(desk.TrustAll, desk.DistrustAll, desk.Lark))
			})
			line()
			m.trustedList()
		})
		m.delegateSection()
		section(t.LearnSection, func() {
			setting(t.KeepLearning, func() string {
				l := at().Learning
				switch {
				case !l.On:
					return t.LearnOff
				case l.Total > 0:
					return t.Reading(l.Done, l.Total)
				case l.Last.IsZero():
					return t.LearnSoon
				}
				return t.Learned(m.ago(l.Last)())
			}, func() {
				m.toggle(t.KeepLearning, func() bool { return at().Learning.On }, m.pair(desk.Learn, desk.StopRead, desk.Lark))
			})
			ui.Show(func() bool { return at().Learning.Known > 0 }, func() {
				line()
				setting(t.ForgetAll, t.ForgetSub, func() {
					button(t.Forget, nil, danger, func() { m.Do(desk.Action{Do: desk.Forget}) }).Disabled(m.locked)
				})
			})
		})
		m.lookSection()
		m.aboutSection()
		if m.Demo {
			ui.Text(t.Demo).Style(small, s.TextAlign(s.Center))
		}
	})
}

func (m *Model) lookSection() {
	t := m.T
	section(t.Look2, func() {
		ui.Row().Style(row).Children(func() {
			ui.Text(t.Appearance).Style(strong, s.Grow(1))
			ui.Segmented(m.Appearance, t.Appearances[:]...).Label(t.Appearance)
		})
		line()
		ui.Row().Style(row).Children(func() {
			ui.Text(t.Language).Style(strong, s.Grow(1))
			ui.SelectNamed(m.Language, append([]string{""}, words.Tags...), func(tag string) string {
				if tag == "" {
					return t.Appearances[0]
				}
				return words.Names[tag]
			}).Label(t.Language).Style(s.Width(200)).OnChange(func() { m.Choose(m.Language.Peek()) })
		})
	})
}

func (m *Model) aboutSection() {
	t, at := m.T, m.snap.Get
	section(t.About, func() {
		fact := func(name string, value func() string) {
			ui.Row().Style(row).Children(func() {
				ui.Text(name).Style(strong, s.Grow(1))
				ui.Text(value).Style(normal, digits, s.TextColor(s.Palette.TextMuted)).Selectable()
			})
		}
		if m.Update != nil {
			setting(t.AppVersion, m.AppVersion, func() { button(t.CheckUpdates, nil, plain, m.Update) })
			line()
		} else if m.AppVersion != "" {
			fact(t.AppVersion, func() string { return m.AppVersion })
			line()
		}
		fact(t.Version, func() string { return at().Version })
		line()
		fact(t.Running, func() string {
			if at().Started.IsZero() {
				return "—"
			}
			return t.Since(at().Started)
		})
		line()
		fact(t.Health, func() string {
			if at().Healthy < 0 {
				return "—"
			}
			return i18n.FormatNumber(t.Locale, at().Healthy, i18n.NumberOptions{Percent: true, MinFractionDigits: 1, MaxFractionDigits: 1})
		})
	})
}

func (m *Model) trustedList() {
	t := m.T
	of := func() []desk.Trusted { return m.snap.Get().Trusts }
	ui.Column().Style(s.Padding(12, 16), s.Gap(8)).Children(func() {
		ui.Text(t.TrustedList).Style(strong)
		ui.Row().Style(s.Wrap(true), s.Gap(8)).Children(func() {
			ui.For(of, func(x desk.Trusted) string { return x.ID }, func(x desk.Trusted) {
				ui.Row().Style(s.Gap(6), s.Height(30), s.Padding(0, 2, 0, 5), s.Radius(15), s.Background(quiet), s.NoShrink(true)).Children(func() {
					face(x.Name, x.Group, 20)
					ui.Text(x.Name).Style(s.FontSize(12), s.NoWrap(true))
					iconButton(icons.X, t.Remove+" "+x.Name, func() { m.Do(desk.Action{Do: desk.Distrust, ID: x.ID, App: x.App, Name: x.Name}) }).Disabled(m.locked).
						Style(s.Width(24), s.Height(24), s.Radius(12))
				})
			})
			ui.Show(func() bool { return len(of()) == 0 }, func() { ui.Text(t.NobodyTrusted).Style(small) })
		})
	})
}
