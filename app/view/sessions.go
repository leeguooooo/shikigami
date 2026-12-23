package view

import (
	"slices"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// sessions is a list to find a session in and open it.
func (m *Model) sessions() {
	t := m.T
	query := ui.NewSignal("")
	of := func() []desk.Thread {
		return slices.DeleteFunc(slices.Clone(m.snap.Get().Sessions), func(x desk.Thread) bool {
			return !matches(x.Name, query.Get()) && !matches(x.Chat, query.Get())
		})
	}
	column(t.Sessions2, nil)
	sheet(func() {
		ui.SearchField(query).Placeholder(t.SearchSessions).Label(t.SearchSessions).Style(s.Height(34))
		ui.Show(func() bool { return len(of()) > 0 }, func() {
			ui.Column().Style(card).Children(func() {
				ui.For(of, func(x desk.Thread) string { return x.ID }, func(x desk.Thread) {
					between(func() bool { l := of(); return len(l) == 0 || l[0].ID == x.ID })
					ui.Row().Style(row, s.Padding(9, 16)).Children(func() {
						look := toneQuiet
						if x.State == desk.Working {
							look = toneAccent
						}
						glyph(icons.SquareTerminal, look, 32)
						ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
							ui.Text(x.Name).Style(strong, oneLine)
							ui.Text(func() string {
								sub := t.Sessions[x.State]
								if x.Chat != "" {
									sub += " · " + t.Follows(x.Chat)
								}
								return sub + " · " + m.ago(x.Last)()
							}).Style(small, oneLine)
						})
						act, label := desk.OpenSession, t.Open
						if x.State == desk.Closed {
							act, label = desk.Reopen, t.OpenAgain
						}
						button(label, nil, plain, func() { m.Do(desk.Action{Do: act, ID: x.ID, Name: x.Name}) })
					})
				})
			})
		}, func() {
			if ui.Untrack(query.Get) == "" {
				nothing(icons.SquareTerminal, t.NoSessions, t.NoSessionsSub, nil)
			} else {
				nothing(icons.Search, t.NoMatch, "", nil)
			}
		})
	})
}
