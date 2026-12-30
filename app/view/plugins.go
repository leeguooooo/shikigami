package view

import (
	"context"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
)

// added is never nil, as box.
func (m *Model) added() desk.Plugins {
	if x := m.snap.Get().Plugins; x != nil {
		return *x
	}
	return desk.Plugins{}
}

// brought is the result that is unfolded, and what is known of it so far.
type brought struct {
	run  string
	read bool
	// ask is the press that it answers.
	ask *int
	desk.PluginResult
}

var runTones = map[string]tone{"accepted": toneAccent, "starting": toneAccent, "completed": toneGood, "failed": toneBad, "unknown": toneWait, "damaged": toneWait}

// plugins is the end of the page of tools: what the user added in their own
// terminal, and what became of it. Nobody without a plugin sees any of it.
func (m *Model) plugins() {
	t, open := m.T.Plugins, ui.NewSignal(brought{})
	ui.Show(func() bool { x := m.added(); return x.Broken || len(x.Items) > 0 }, func() {
		ui.Column().Style(s.Gap(16), s.NoShrink(true)).Children(func() {
			section(t.Title, func() {
				ui.Show(func() bool { return m.added().Broken }, func() {
					ui.Box().Style(row).Children(func() { ui.Text(t.Broken).Style(small, s.TextColor(amber)).Selectable() })
				})
				ui.For(func() []desk.Plugin { return m.added().Items }, func(x desk.Plugin) desk.Plugin { return x }, func(x desk.Plugin) {
					between(func() bool { l := m.added().Items; return len(l) == 0 || l[0].Name == x.Name })
					m.plugin(x)
				})
			})
			ui.Show(func() bool { return !m.added().Broken }, func() {
				section(t.Runs, func() {
					ui.Show(func() bool { return len(m.added().Runs) == 0 }, func() {
						ui.Box().Style(row).Children(func() { ui.Text(t.NoRuns).Style(small) })
					})
					ui.For(func() []desk.PluginRun { return m.added().Runs }, func(x desk.PluginRun) string { return x.ID + x.State }, func(x desk.PluginRun) {
						between(func() bool { l := m.added().Runs; return len(l) == 0 || l[0].ID == x.ID })
						m.pluginRun(x, open)
					})
				})
			})
			ui.Text(t.Footer).Style(small, s.Padding(0, 4), s.Margin(-8, 0, 0, 0))
		})
	})
}

func (m *Model) plugin(x desk.Plugin) {
	t := m.T.Plugins
	ui.Row().Style(row, s.Gap(12), s.Align(s.Start)).Children(func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(x.Name).Style(strong)
			if x.Ready {
				ui.Text(x.About).Style(small)
				ui.Text(t.When + x.When).Style(small)
			} else {
				ui.Text(t.OffSub).Style(small, s.TextColor(amber))
			}
			ui.Text(tilde(x.Path)).Style(small).Selectable()
		})
		if x.Ready {
			pill(t.Ready, toneGood)
		} else {
			pill(t.Off, toneWait)
		}
	})
}

func (m *Model) pluginRun(x desk.PluginRun, open *ui.Signal[brought]) {
	t := m.T.Plugins
	title := x.Title
	if title == "" {
		title = t.Damaged
	}
	about := x.Plugin
	if about == "" {
		about = x.ID
	}
	shown := func() bool { return x.Result && open.Get().run == x.ID }
	ui.Row().Style(row, s.Gap(12)).Children(func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(title).Style(strong, oneLine)
			ago := m.ago(x.At)
			ui.Text(func() string { return dotted(about, ago()) }).Style(small)
		})
		pill(t.States[x.State], runTones[x.State])
		if r, ok := m.svc.(desk.PluginReader); ok && x.Result {
			ui.DynamicOn(shown, func(on bool) {
				label, do := t.See, func() { m.readResult(r, x.ID, open) }
				if on {
					label, do = t.Hide, func() { open.Set(brought{}) }
				}
				button(label, nil, bare, do).Label(label + " " + title)
			})
		}
	})
	ui.Show(shown, func() {
		ui.Column().Style(s.Padding(0, 16, 14, 16), s.Gap(8)).Children(func() {
			ui.Text(t.Theirs).Style(small)
			ui.Text(func() string {
				switch got := open.Get(); {
				case !got.read:
					return t.Loading
				case got.Text == "":
					return t.Nothing
				default:
					return got.Text
				}
			}).Style(normal, s.LineHeight(1.6)).Selectable()
		})
	})
}

// readResult unfolds what a run brought back. A later press counts, whichever
// answer comes first.
func (m *Model) readResult(r desk.PluginReader, id string, open *ui.Signal[brought]) {
	ask := new(int)
	open.Set(brought{run: id, ask: ask})
	go func() {
		got, err := r.PluginResult(context.Background(), id)
		m.post(func() {
			if open.Peek().ask != ask {
				return
			}
			if err != nil {
				open.Set(brought{})
				m.fail(err)
				return
			}
			open.Set(brought{run: id, read: true, ask: ask, PluginResult: got})
		})
	}()
}
