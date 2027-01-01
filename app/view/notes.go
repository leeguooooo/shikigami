package view

import (
	"cmp"
	"encoding/json"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

const reposShown = 6

func (m *Model) lookAtNotes() {
	if m.snap.Peek().Notes != nil && !m.locked.Peek() {
		m.Do(desk.Action{Do: desk.NotesLook})
	}
}

// notes are those of memory-use: to start them, where they are, and where they
// are synced to.
func (m *Model) notes() {
	ui.DynamicOn(func() string { // drawn anew only when something about them changed
		x := m.snap.Get().Notes
		if x == nil || x.State == "looking" && x.Doing == "" {
			return ""
		}
		key, _ := json.Marshal(x)
		return string(key)
	}, func(key string) {
		if key == "" {
			return
		}
		x, t := *ui.Untrack(m.snap.Get).Notes, m.T.Notes
		section(t.Title, func() {
			switch x.State {
			case "old":
				setting(t.Old, t.OldSub, func() {
					if x.Doing == "" {
						button(t.Update, nil, plain, m.press(desk.NotesUpdate, "", "")).Disabled(m.locked)
					}
				})
			case "failed":
				setting(t.Broken, cmp.Or(x.Said, t.BrokenSub), func() {
					if x.Doing == "" {
						button(m.T.AI.Again, nil, plain, m.press(desk.NotesLook, "", "")).Disabled(m.locked)
					}
				})
			case "local", "synced":
				m.notesHere(x)
			default:
				setting(t.Lead, t.LeadSub, func() {
					if x.Doing == "" {
						button(t.Start, nil, primary, m.press(desk.NotesStart, "", "")).Label(t.Start + " " + t.Title).Disabled(m.locked)
					}
				})
			}
			if x.Doing != "" {
				line()
				m.notesDoing(x)
			}
			if x.Trouble != nil && t.Troubles[x.Trouble.What] != "" {
				line()
				ui.Row().Style(row).Children(func() {
					ui.Icon(icons.CircleAlert).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
					said := t.Troubles[x.Trouble.What]
					if why := t.Whys[x.Trouble.Why]; why != "" {
						said += m.T.Space + why
					} else if x.Trouble.Said != "" {
						said += "\n" + x.Trouble.Said
					}
					ui.Text(said).Style(normal, s.Grow(1), s.MinWidth(0))
					button(t.Close, nil, bare, m.press(desk.NotesCalm, "", "")).Disabled(m.locked)
				})
			}
			if x.Picking && x.State == "local" && x.Doing == "" {
				line()
				m.pickRepo(x)
			}
			if x.State == "local" || x.State == "synced" {
				m.imports(x)
				m.recordingsRow(x.Recordings)
			}
		})
		m.bringing(x)
		if x.State == "local" || x.State == "synced" {
			m.recordings(x.Recordings)
		}
	})
}

func (m *Model) notesHere(x desk.Notes) {
	t := m.T.Notes
	setting(t.Here, dotted(x.Dir, t.Count(x.Count)), func() {
		button(t.OpenDir, nil, plain, m.press(desk.NotesOpen, "", "")).Disabled(m.locked)
	})
	line()
	if x.State == "local" {
		setting(t.Alone, t.AloneSub, func() {
			if x.Doing == "" && !x.Picking {
				button(t.Connect, nil, plain, m.press(desk.NotesRepos, "", "")).Disabled(m.locked)
			}
		})
		return
	}
	title := t.Synced
	if x.Problem != "" || x.Waiting > 0 {
		title = t.NotSynced
	}
	ui.Row().Style(row, s.Gap(16)).Children(func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(dotted(title, x.Repo)).Style(strong)
			when := m.ago(x.Last)
			ui.Text(func() string {
				last := t.Never
				if !x.Last.IsZero() {
					last = t.Last(when())
				}
				if x.Waiting > 0 {
					return dotted(last, t.Waiting(x.Waiting))
				}
				return last
			}).Style(small)
			if why := t.Problems[x.Problem]; why != "" {
				ui.Text(why).Style(small, s.TextColor(amber))
			}
		})
		if x.Doing == "" && x.Problem != "conflict" && x.Problem != "target" { // pressing again would not help
			label := t.Fix[x.Problem]
			if label == "" {
				label = t.SyncNow
			}
			button(label, nil, plain, m.press(desk.NotesSync, "", "")).Disabled(m.locked)
		}
	})
}

func (m *Model) notesDoing(x desk.Notes) {
	t := m.T.Notes
	ui.Row().Style(row).Children(func() {
		ui.Spinner().Style(s.Width(14), s.Height(14), s.NoShrink(true))
		ui.Text(t.Doing[x.Doing]).Style(normal, s.Grow(1), s.MinWidth(0))
		if x.Doing == "apple" || x.Doing == "login" || x.Doing == "create" { // what the user does elsewhere
			button(t.Stop, nil, bare, m.press(desk.NotesStop, "", "")).Disabled(m.locked)
		}
	})
	if x.Code == "" {
		return
	}
	line()
	ui.Row().Style(row).Children(func() {
		ui.Text(t.Code).Style(normal, s.Grow(1), s.MinWidth(0))
		ui.Text(x.Code).Style(s.FontSize(18), s.FontWeight(s.Semibold), digits).Selectable()
		button(t.CopyCode, icons.Copy, plain, func() { m.copy(x.Code) })
	})
}

// pickRepo lists the private repositories of the user, and takes an address.
func (m *Model) pickRepo(x desk.Notes) {
	t := m.T.Notes
	use := func(name string) func() {
		return func() { m.Do(desk.Action{Do: desk.NotesConnect, Name: name, Text: name}) }
	}
	query := ui.NewSignal("")
	setting(t.Pick, t.PickSub, func() {
		button(t.New, icons.ExternalLink, plain, m.press(desk.NotesNew, "", "")).Disabled(m.locked)
		iconButton(icons.X, t.Close, m.press(desk.NotesCalm, "", ""))
	})
	ui.Column().Style(s.Padding(0, 16, 12, 16)).Children(func() {
		ui.SearchField(query).Placeholder(t.PickHint).Label(t.PickHint).Style(s.Height(34), s.Width(s.Fill))
	})
	ui.DynamicOn(func() string { return strings.TrimSpace(query.Get()) }, func(q string) {
		shown := 0
		one := func(name, about string) {
			line()
			ui.Row().Style(row).Children(func() {
				ui.Text(name).Style(strong, s.MinWidth(0), oneLine)
				if about != "" {
					pill(about, toneQuiet)
				}
				ui.Spacer()
				button(t.Use, nil, plain, use(name)).Label(t.Use + " " + name).Disabled(m.locked)
			})
		}
		for _, r := range x.Repos {
			if shown == reposShown || !strings.Contains(strings.ToLower(r.Name), strings.ToLower(q)) {
				continue
			}
			shown++
			about := ""
			if r.Empty {
				about = t.EmptyRepo
			}
			one(r.Name, about)
		}
		if shown == 0 && strings.Contains(q, "/") {
			one(q, "")
		}
	})
}
