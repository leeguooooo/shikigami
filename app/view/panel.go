package view

import (
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// Panel is what hangs from the menu bar: how things are, the switch for all
// of it, and what waits. Agreeing takes the main window, where the whole
// request shows.
func (m *Model) Panel(open func(), quit func()) func() {
	return func() {
		t, c := m.T, ui.Current()
		c.SetThemes(themes())
		c.Root().Style(s.Background(s.Transparent))
		// Opaque: the material of a popover follows the system and not the
		// look chosen in the app.
		ui.Column().Style(s.Width(s.Fill), s.Height(s.Fill), s.Background(s.Palette.Background)).Children(func() {
			ui.DynamicOn(m.phase.Get, func(p phase) {
				switch p {
				case loading:
					ui.Row().Style(s.Padding(20), s.Gap(10)).Children(func() {
						ui.Spinner()
						ui.Text(t.Loading).Style(normal)
					})
				case failed:
					ui.Row().Style(s.Padding(16), s.Gap(12)).Children(func() {
						glyph(icons.Unplug, toneBad, 36)
						ui.Text(func() string { return t.Failures[m.fault.Get()].Title }).Style(strong, s.Grow(1))
						button(t.OpenApp, nil, plain, open)
					})
				default:
					m.panelBody(open)
				}
			})
			line()
			ui.Row().Style(s.Padding(6, 8), s.NoShrink(true)).Children(func() {
				button(t.OpenApp, nil, bare, open)
				ui.Spacer()
				button(t.Quit, nil, bare, quit)
			})
		})
	}
}

func (m *Model) panelBody(open func()) {
	t := m.T
	ui.Row().Style(s.Padding(16, 16, 12, 16), s.Gap(12), s.NoShrink(true)).Children(func() {
		ui.DynamicOn(func() *ui.SVG { return m.mood().icon }, func(icon *ui.SVG) { glyph(icon, ui.Untrack(m.mood).tone, 36) })
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(func() string { return m.mood().title }).Style(heading)
			ui.Text(func() string { return m.mood().sub }).Style(small)
		})
	})
	ui.Box().Style(s.Padding(0, 16, 16, 16), s.NoShrink(true)).Children(func() {
		ui.DynamicOn(func() string {
			x := m.snap.Get()
			if x.Fault != desk.NoFault {
				return string(x.Fault)
			}
			if x.Paused {
				return "paused"
			}
			return ""
		}, func(k string) {
			var b ui.Element
			switch k {
			case "":
				b = button(t.PauseAll, icons.Pause, plain, m.Toggle)
			case "paused":
				b = button(t.ResumeAll, icons.Play, primary, m.Toggle)
			default:
				b = button(t.FaultFix[desk.Fault(k)], nil, primary, func() { m.Do(desk.Action{Do: desk.Retry}) })
			}
			b.Style(s.Width(s.Fill), s.Height(34)).Disabled(m.locked)
		})
	})
	ui.Show(func() bool { return len(m.snap.Get().Asks) > 0 }, func() {
		line()
		ui.Column().Style(s.Padding(10, 8), s.Gap(2)).Children(func() {
			ui.Box().Style(s.Padding(0, 8, 4, 8)).Children(func() { caption(t.ForYou) })
			ui.For(func() []desk.Ask { a := m.snap.Get().Asks; return a[:min(3, len(a))] }, func(a desk.Ask) string { return a.ID }, func(a desk.Ask) {
				first, _, _ := strings.Cut(a.Text, "\n")
				ui.ButtonBase().Label(a.From+" "+first).Style(s.Direction(s.Horizontal), s.Align(s.Center), s.Gap(10), s.Padding(8), s.Radius(8),
					s.Hover(s.Background(quiet)), s.FocusVisible(s.Background(quiet))).
					OnClick(func() { m.Go(pageHome); open() }).Children(func() {
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Row().Style(s.Gap(6)).Children(func() {
							ui.Text(a.From).Style(strong, oneLine)
							ui.Text(m.ago(a.At)).Style(small, s.NoWrap(true))
						})
						ui.Text(first).Style(small, oneLine)
					})
					ui.Icon(icons.ChevronRight).Style(s.Width(15), s.Height(15), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
				})
			})
		})
	})
}
