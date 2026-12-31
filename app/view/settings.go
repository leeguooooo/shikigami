package view

import (
	"github.com/egoist/mygo"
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
	ui.DynamicOn(m.madeOn.Get, func(at string) {
		switch at {
		case "":
			m.allSettings()
		case madeAll:
			m.madePage()
		case madeInside:
			m.inside()
		default:
			m.licence(at)
		}
	})
}

func (m *Model) allSettings() {
	t := m.T
	at := m.snap.Get
	column(t.Settings, nil)
	sheet(func() {
		if onPhone {
			m.lookSection()
			m.macSection()
			m.aboutSection()
			return
		}
		if m.host != nil {
			m.twiceNote()
			m.farSection()
			m.onlyThere()
			m.aboutSection()
			return
		}
		m.reread()
		m.twiceNote()
		m.lookSection()
		m.appSection()
		m.deviceSection()
		m.noticeSection()
		m.permitSection()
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
			ui.Show(func() bool { return !m.noLark() }, func() {
				setting(t.TrustAll, t.TrustAllSub, func() {
					m.toggle(t.TrustAll, func() bool { return at().TrustAll }, m.pair(desk.TrustAll, desk.DistrustAll, desk.Lark))
				})
				line()
			})
			m.trustedList()
		})
		ui.Show(func() bool { return at().Marks != nil }, m.markSection)
		m.delegateSection()
		section(t.LearnSection, func() {
			m.aiSetting()
			m.folderSetting()
			m.voiceSetting()
			m.learnSetting()
			ui.Show(func() bool { return at().Learning.Known > 0 }, func() {
				line()
				setting(t.ForgetAll, t.ForgetSub, func() {
					button(t.Forget, nil, danger, func() { m.Do(desk.Action{Do: desk.Forget}) }).Disabled(m.locked)
				})
			})
		})
		if m.Updater != nil {
			m.updateSection()
		}
		m.backupSection()
		m.problemSection()
		m.putAway()
		m.aboutSection()
		if m.Demo {
			ui.Text(t.Demo).Style(small, s.TextAlign(s.Center))
		}
	})
}

// markSection is how an AI writes for the user: told apart by a mark, or as the
// user themselves, each with what others see then.
func (m *Model) markSection() {
	t := m.T.Net
	section(t.MarkTitle, func() {
		type seen struct {
			on     bool
			undone int
		}
		now := func() seen { x := m.snap.Get().Marks; return seen{x != nil && x.On, m.undone.Get()} }
		v := ui.NewSignal(ui.Untrack(now).on)
		ui.Watch(now, func(x, _ seen) { v.Set(x.on) })
		ui.RadioGroup(func() {
			for _, way := range []struct {
				on              bool
				name, what, egs string
			}{{true, t.MarkOn, t.MarkOnSub, t.MarkWord + t.MarkOnEg}, {false, t.MarkOff, t.MarkOffSub, t.MarkOffEg}} {
				ui.Column().Style(s.Padding(12, 16), s.Gap(8)).Children(func() {
					ui.Radio(v, way.on, way.name).Disabled(m.locked).OnChange(func() {
						m.note(desk.Action{Do: desk.NoteMark, Tag: "all", Text: map[bool]string{true: "on", false: "off"}[way.on]})
					})
					ui.Text(way.what).Style(small)
					ui.Text(way.egs).Style(normal, s.Padding(8, 12), s.Background(quiet), s.Radius(12), s.AlignSelf(s.Start))
				})
			}
		}).Label(t.MarkTitle)
		line()
		ui.Text(t.MarkSub).Style(small, s.Padding(12, 16))
	})
}

func (m *Model) lookSection() {
	t := m.T
	section(t.Look2, func() {
		ui.Row().Style(row).Children(func() {
			ui.Icon(icons.Globe).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
			ui.Text(t.Tongue()).Style(strong, s.Grow(1))
			ui.SelectNamed(m.Language, append([]string{""}, words.Tags...), func(tag string) string {
				if tag == "" {
					return t.Appearances[0]
				}
				return words.Names[tag]
			}).Label(t.Language).Style(s.Width(200)).OnChange(func() { m.Choose(m.Language.Peek()) })
		})
		line()
		ui.Row().Style(row).Children(func() {
			ui.Text(t.Appearance).Style(strong, s.Grow(1))
			ui.Segmented(m.Appearance, t.Appearances[:]...).Label(t.Appearance)
		})
		m.countSetting()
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
		if m.Updater == nil {
			if m.AppVersion != "" {
				fact(t.AppVersion, func() string { return m.AppVersion })
				line()
			}
			fact(t.Version, func() string { return at().Version })
			line()
		}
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
		line()
		setting(t.Made.Title, t.Made.Sub, func() { button(t.Made.See, nil, plain, m.madeWith).Label(t.Made.Title) })
		line()
		ui.Row().Style(row).Children(func() {
			ui.Text(t.Privacy).Style(strong, s.Grow(1))
			button(t.ReadIt, icons.ExternalLink, plain, func() { m.website("privacy/") }).Label(t.Privacy)
		})
	})
}

// website opens a page of the website in the language of the app.
func (m *Model) website(page string) {
	at := "https://shikigami.leeguoo.com/"
	if m.T.Locale != "zh-Hans" {
		at += "en/"
	}
	if err := mygo.Shell.OpenExternal(at + page); err != nil {
		m.fail(err)
	}
}

func (m *Model) trustedList() {
	t := m.T
	of := func() []desk.Trusted { return m.snap.Get().Trusts }
	ui.Column().Style(s.Padding(12, 16), s.Gap(8)).Children(func() {
		ui.Text(t.TrustedList).Style(strong)
		ui.Row().Style(s.Wrap(true), s.Gap(8)).Children(func() {
			ui.For(of, func(x desk.Trusted) string { return x.ID }, func(x desk.Trusted) {
				ui.Row().Style(s.Gap(6), s.Height(30), s.Padding(0, 2, 0, 5), s.Radius(15), s.Background(quiet), s.NoShrink(true)).Children(func() {
					m.portrait(map[bool]string{true: "chat:" + x.ID, false: keyOf(desk.Contact{ID: x.ID, App: x.App})}[x.Group], x.Name, x.Group, 20)
					ui.Text(x.Name).Style(s.FontSize(12), s.NoWrap(true))
					iconButton(icons.X, t.Remove+" "+x.Name, func() { m.Do(desk.Action{Do: desk.Distrust, ID: x.ID, App: x.App, Name: x.Name}) }).Disabled(m.locked).
						Style(s.Width(24), s.Height(24), s.Radius(12))
				})
			})
			ui.Show(func() bool { return len(of()) == 0 }, func() { ui.Text(t.NobodyTrusted).Style(small) })
		})
	})
}
