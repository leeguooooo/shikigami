package view

import (
	"cmp"
	"context"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// The colors of the circles. Their names are always beside them.
var (
	circleInk = map[desk.Circle]tone{
		desk.Unsorted: {s.LightDark(s.Hex("#5f6672"), s.Hex("#b9bec8")), s.LightDark(s.Hex("#eceef1"), s.Hex("#34373e"))},
		desk.Work:     {accent, s.LightDark(s.Hex("#e5ebfb"), s.Hex("#2a3354"))},
		desk.Life:     {s.LightDark(s.Hex("#b0476b"), s.Hex("#f2a3bf")), s.LightDark(s.Hex("#f9e4ec"), s.Hex("#4a2938"))},
		desk.Fans:     {s.LightDark(s.Hex("#1c7a68"), s.Hex("#7fd6c2")), s.LightDark(s.Hex("#dcf2ec"), s.Hex("#1f3f3a"))},
	}
	circleGround = map[desk.Circle]s.Color{
		desk.Unsorted: s.LightDark(s.Hex("#f8f8f9"), s.Hex("#212226")),
		desk.Work:     s.LightDark(s.Hex("#f4f7fe"), s.Hex("#1e212c")),
		desk.Life:     s.LightDark(s.Hex("#fef6f8"), s.Hex("#271f24")),
		desk.Fans:     s.LightDark(s.Hex("#f4fbf9"), s.Hex("#1d2624")),
	}
	// The page of people is one sheet of paper with a pane beside it.
	paper    = s.LightDark(s.Hex("#ffffff"), s.Hex("#1b1c20"))
	pane     = s.LightDark(s.Hex("#fafbfc"), s.Hex("#202226"))
	orbitInk = s.LightDark(s.Hex("#e3e6eb"), s.Hex("#33363d"))
)
var circles = []desk.Circle{"", desk.Work, desk.Life, desk.Fans, desk.Unsorted}

// sorts are all that somebody can be in.
var sorts = []desk.Circle{desk.Work, desk.Life, desk.Fans, desk.Unsorted}

// webbing is what the page of people keeps while it shows.
type webbing struct {
	*Model
	circle *ui.Signal[int]
	query  *ui.Signal[string]
	chosen *ui.Signal[string]          // the ID of the person whose card shows
	picked *ui.Signal[map[string]bool] // by ID, to change together
	edit   *ui.Signal[string]          // the part that is being written: key|what
	worker *ui.Signal[string]          // the session whose chats show; none: those of the person
	rows   *ui.Signal[int]             // 1: the sessions as a list
	toLeft bool                        // the list opens at who left the company
	// sought is whom the apps find for the query, and guest the one of them whose
	// card was opened though they are not on the page.
	sought *ui.Signal[sought]
	guest  *ui.Signal[desk.Known]
	room   *ui.Signal[string] // only those of this group, by its chat; empty: everybody
}

// told is the last change, as the page of people says it.
type told struct {
	text string
	undo string
	// A nickname without its scene: the user is asked for it.
	which desk.Which
}

func (m *Model) net() {
	w := &webbing{m, ui.NewSignal(0), ui.NewSignal(""), ui.NewSignal(m.openCard), ui.NewSignalFunc(map[string]bool{}, nil), ui.NewSignal(""), ui.NewSignal(ui.Untrack(m.busiest)), ui.NewSignal(0), false, nil, ui.NewSignalFunc(desk.Known{}, nil), ui.NewSignal("")}
	stays(m, "chosen", w.chosen)
	stays(m, "circle", w.circle)
	stays(m, "query", w.query)
	stays(m, "worker", w.worker)
	stays(m, "rows", w.rows)
	stays(m, "guest", w.guest)
	stays(m, "room", w.room)
	apps := w.directories()
	if onPhone {
		apps = nil
	}
	w.sought = w.lookFor(w.query.Get, func(string) bool { return false }, apps, func(desk.Found) {})
	m.openCard = ""
	m.told.Set(told{})
	ui.Watch(m.lookedBy.Get, func(q, _ string) {
		if q != "" {
			w.query.Set(q)
			m.lookedBy.Set("")
		}
	})
	ui.Watch(m.peopleTab.Get, func(tab, _ int) {
		if tab != 1 {
			m.onlyGuesses.Set(false)
		}
	})
	ui.DynamicOn(func() bool { return m.peopleTab.Get() == 4 }, func(rules bool) {
		if rules {
			w.header()
			m.sheet(func() {
				w.sources()
				w.heardSetting()
				m.tagRules()
			})
			return
		}
		w.header()
		body := ui.Row().Style(s.Grow(1), s.MinHeight(0), s.Align(s.Stretch), s.Background(paper), s.Position(s.Relative))
		size := body.Size()
		body.Children(func() {
			ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
				ui.Show(func() bool { return w.strangers() && w.peopleTab.Get() != 3 }, func() {
					ui.Column().Style(s.Padding(2, 20, 12, 20), s.NoShrink(true)).Children(w.meet)
				})
				ui.Show(func() bool { return !onPhone && w.appless() && w.peopleTab.Get() != 3 }, func() {
					ui.Column().Style(s.Padding(2, 20, 12, 20), s.NoShrink(true)).Children(w.needsApp)
				})
				ui.Show(func() bool { return len(apps) > 0 && w.peopleTab.Get() != 3 }, func() { w.others(apps) })
				w.asks()
				w.nicks()
				ui.DynamicOn(m.peopleTab.Get, func(tab int) {
					if tab == 3 {
						w.sessions()
						return
					}
					none := func() {
						if ui.Untrack(func() bool { return len(m.web().People) == 0 }) {
							nothing(icons.Users, m.T.Net.None, m.T.Net.NoneSub, nil)
						} else {
							ui.Show(func() bool { return len(w.beyond()) == 0 }, func() { nothing(icons.Users, m.T.NoMatch, "", nil) }, func() { ui.Spacer() })
						}
					}
					switch tab {
					case 1:
						ui.Show(func() bool { return len(w.shown())+len(w.hearsay()) > 0 || w.unsure() }, w.list, none)
					case 2:
						ui.Show(func() bool { return len(w.shown()) > 0 }, w.org, none)
					default:
						ui.Show(func() bool { return len(w.drawable()) > 0 || !w.narrowed() && w.leavers() > 0 }, w.graph, func() { w.undrawn(none) })
					}
				})
				w.speak()
			})
			// In a narrow window the card lies over the rest, and only when
			// something was chosen.
			type side struct {
				id     string
				narrow bool
			}
			ui.DynamicOn(func() side {
				id, wide := w.person(w.chosen.Get()).ID, size.Get().Width
				if h, ok := strings.CutPrefix(w.chosen.Get(), heardMark); ok && w.heardOne(h).ID != "" {
					id = heardMark + h
				}
				if w.chosen.Get() == "me" {
					id = "me"
				}
				x := side{id, wide < 780}
				if session := w.worker.Get(); m.peopleTab.Get() == 3 && session != "" {
					if x.id = "session " + session; x.narrow && !strings.HasPrefix(w.edit.Get(), "matter|") {
						x.id = ""
					}
				}
				if wide < 1 {
					return side{narrow: true}
				}
				return x
			}, func(x side) {
				if x.narrow && x.id == "" {
					return
				}
				at := s.Of(s.Width(340), s.NoShrink(true))
				if x.narrow {
					at = s.Of(s.Position(s.Absolute), s.Left(0), s.Top(0), s.Width(s.Fill), s.Height(s.Fill))
				} else {
					rule()
				}
				ui.Column().Style(at, s.Background(pane)).Children(func() {
					ui.ScrollView().TrackScroll(m.scrolled("card")).Style(s.Grow(1), s.MinHeight(0)).Children(func() {
						ui.Column().Style(s.Width(s.Fill), s.Padding(20, 20, 28, 20)).Children(func() {
							if id, ok := strings.CutPrefix(x.id, "session "); ok {
								w.workerCard(id, x.narrow)
							} else if id, ok := strings.CutPrefix(x.id, heardMark); ok {
								w.heardCard(id)
							} else if x.id != "" && x.id != "me" {
								w.card(x.id)
							} else {
								w.mine()
							}
						})
					})
				})
			})
		})
	})
}

func (w *webbing) modes() {
	t := w.T.Net
	ui.DynamicOn(w.works, func(works bool) {
		names, tabs := []string{t.Graph, t.List, t.Org, t.Sessions, t.Sources}, []int{0, 1, 2, 3, 4}
		if !works { // nobody reports to anybody
			names, tabs = slices.Delete(names, 2, 3), slices.Delete(tabs, 2, 3)
			if w.peopleTab.Peek() == 2 {
				w.peopleTab.Set(1)
			}
		}
		place := func(tab int) int { return max(0, slices.Index(tabs, tab)) }
		at := ui.NewSignal(place(w.peopleTab.Peek()))
		ui.Watch(w.peopleTab.Get, func(tab, _ int) { at.Set(place(tab)) })
		ui.Segmented(at, names...).Label(w.T.People).OnChange(func() { w.peopleTab.Set(tabs[at.Peek()]) })
	})
}

// header is what to look at: in one row, or in two where the window is
// narrow.
func (w *webbing) header() {
	t := w.T.Net
	head := ui.Column().DragWindow().Style(s.Padding(12, 20, 10, 20), s.Gap(10), s.NoShrink(true), s.Background(paper))
	size := head.Size()
	title := func() {
		w.backButton(nil)
		ui.Text(w.T.People).Style(display, s.NoWrap(true), s.Margin(0, 6, 0, 0))
		w.reading()
	}
	pick := func() {
		// The audience and who is not sorted have a place only while there are any.
		type also struct{ fans, loose bool }
		ui.DynamicOn(func() also { return also{w.fans(), w.unsorted() > 0} }, func(x also) {
			var list []int
			var names []string
			for i, c := range circles {
				if c == desk.Fans && !x.fans || c == desk.Unsorted && !x.loose {
					continue
				}
				list, names = append(list, i), append(names, w.circleName(c))
			}
			if !slices.Contains(list, w.circle.Peek()) {
				w.circle.Set(0)
			}
			place := func(c int) int { return max(0, slices.Index(list, c)) }
			at := ui.NewSignal(place(w.circle.Peek()))
			ui.Watch(w.circle.Get, func(c, _ int) { at.Set(place(c)) })
			ui.Segmented(at, names...).Label(t.All).OnChange(func() { w.circle.Set(list[at.Peek()]) })
		})
		w.byRoom()
		w.modes()
	}
	search := func() {
		ui.Spacer()
		searchField(w.query).Placeholder(t.Search).Label(t.Search).Style(s.Height(30), s.Width(210))
	}
	line := func(parts ...func()) {
		r := ui.Row().Style(s.Wrap(true), s.Align(s.Center), s.Gap(10))
		if !onPhone && len(parts) > 1 { // the first
			r.Style(besideButtons(0, 0, func() float32 { return 20 }))
		}
		r.Children(func() {
			for _, part := range parts {
				part()
			}
		})
	}
	head.Children(func() {
		if ui.Untrack(w.peopleTab.Get) == 4 { // nobody to look for
			line(title, w.modes)
			return
		}
		ui.DynamicOn(func() bool { return size.Get().Width >= 1280 }, func(wide bool) {
			if wide {
				line(title, pick, search)
			} else {
				line(title, search)
				line(pick)
			}
		})
	})
}

// web is never nil, as mailbox.
func (m *Model) web() desk.Net {
	if n := m.snap.Get().Net; n != nil {
		return *n
	}
	return desk.Net{}
}

func (w *webbing) person(id string) desk.Known {
	if i, ok := w.lookup().by[id]; ok && id != "" {
		return w.web().People[i]
	}
	if id == "" {
		return desk.Known{}
	}
	return w.owner(id)
}

func (w *webbing) in() desk.Circle { return circles[w.circle.Get()] }

// shown are the people of the circle that match what is looked for.
func (w *webbing) shown() []desk.Known {
	return slices.DeleteFunc(w.here(), func(k desk.Known) bool { return !w.found(k) || w.unsure() && guessedOf(k) == 0 })
}

// beyond are those the apps found who are not on the page yet.
func (w *webbing) beyond() []desk.Found {
	out := slices.DeleteFunc(slices.Clone(w.sought.Get().found), func(p desk.Found) bool { return w.Model.owner(p.Key).ID != "" || w.hides(p.App) })
	return out[:min(len(out), 6)]
}

// others are their rows. A click opens the card, and with the first thing noted
// there they are on the page. Without anybody it says where it looked.
func (w *webbing) others(apps []desk.App) {
	ui.Show(func() bool {
		x := w.sought.Get()
		return x.query != "" && x.left == 0 && len(w.shown())+len(w.beyond()) == 0
	}, func() {
		ui.Text(func() string { return w.nowhere(w.sought.Get(), apps) }).Style(small, s.Padding(2, 20, 12, 20))
	})
	ui.Show(func() bool { return len(w.beyond()) > 0 }, func() {
		ui.Column().Style(s.Padding(2, 20, 12, 20), s.NoShrink(true)).Children(func() {
			section(w.T.Seek.Beyond, func() {
				ui.For(w.beyond, func(p desk.Found) string { return p.Key }, func(p desk.Found) {
					between(func() bool { l := w.beyond(); return len(l) == 0 || l[0].Key == p.Key })
					ui.ButtonBase().Label(p.Name).OnClick(func() { w.guest.Set(guestOf(p)); w.choose(p.Key) }).Style(row, s.Width(s.Fill), s.Justify(s.Start), s.Hover(s.Background(s.Palette.SurfaceHover))).Children(func() {
						w.portrait(p.Key, p.Name, false, 28)
						ui.Text(p.Name).Style(strong, oneLine)
						ui.Text(dotted(p.Match, p.Team, w.appName(p.App))).Style(small, oneLine)
					})
				})
			})
		})
	})
}

// guestOf is the card of somebody of whom only the app knows.
func guestOf(p desk.Found) desk.Known {
	circle := desk.Work
	if slices.Contains([]desk.App{desk.WeChat, desk.Telegram, desk.WhatsApp}, p.App) {
		circle = desk.Unsorted
	}
	x := desk.Side{Circle: circle, App: string(p.App), Key: p.Key, Name: p.Name}
	if p.Team != "" {
		x.Parts = []desk.Part{{What: "team", Text: p.Team, Sure: true, By: "book"}}
	}
	return desk.Known{ID: p.Key, Name: p.Name, Sides: []desk.Side{x}, Accounts: []desk.Handle{{Key: p.Key, App: string(p.App), Name: p.Name}}}
}

// owner is also the one whose card is open without being on the page.
func (w *webbing) owner(key string) desk.Known {
	if k := w.Model.owner(key); k.ID != "" || key == "" || w.guest.Get().ID != key {
		return k
	}
	return w.guest.Get()
}

// found tells whether somebody matches what is looked for.
func (w *webbing) found(k desk.Known) bool {
	q := w.query.Get()
	if x := w.sought.Get(); x.query != "" && x.query == strings.TrimSpace(q) && slices.ContainsFunc(k.Sides, func(y desk.Side) bool { return x.has(y.Key) }) {
		return true
	}
	return matches(k.Name, q) || w.sharedTopic(k, q) || brought(k, q) != "" || slices.ContainsFunc(k.Rooms, func(r desk.Room) bool { return matches(r.Name, q) }) || slices.ContainsFunc(k.Sides, func(x desk.Side) bool {
		return matches(x.Name, q) || slices.ContainsFunc(x.Parts, func(p desk.Part) bool { return matches(p.Text, q) }) || slices.ContainsFunc(x.Tags, func(g desk.Tag) bool { return matches(g.Text, q) })
	})
}

// note carries out a change, and offers to take it back.
func (m *Model) note(a desk.Action) {
	if m.locked.Peek() {
		m.fail(desk.ErrReadOnly)
		return
	}
	t := m.T.Net
	go func() {
		got, err := m.svc.Note(context.Background(), a)
		m.post(func() {
			if err != nil {
				m.undone.Update(func(n int) int { return n + 1 })
				m.fail(err)
				return
			}
			title := t.Noted
			switch {
			case a.Do == desk.NoteLearn && a.Text == "on":
				title = t.StudyOn
				if app := appOf(a.ID); m.held(desk.App(app)) {
					title = m.heldText()
				}
			case a.Do == desk.NoteLearn:
				title = t.StudyOff
			case a.Do == desk.NoteRewrite:
				title = t.Rewriting
			case a.Do == desk.NoteUndo:
				title = t.Undone
			case a.Do == desk.NoteMark:
				title = t.MarkSet
			case a.Do == desk.NoteDrop:
				title = t.Dropped
			case a.Do == desk.NoteHide && a.Text == "off":
				title = m.T.Hide.Back(t.Apps[a.Tag])
			case a.Do == desk.NoteHide:
				title = m.T.Hide.Gone(t.Apps[a.Tag])
			case len(got.Unclear) > 0 && len(got.Noted) == 0 && a.Do == desk.NoteSay && m.recalls(a.Text):
				// Not something to note, but words that somebody is remembered by.
				m.peopleTab.Set(1)
				m.lookedBy.Set(a.Text)
				return
			case len(got.Unclear) > 0 && len(got.Noted) == 0:
				title = t.Unclear(strings.Join(got.Unclear, " / "))
			case len(got.Noted) > 0:
				title = t.NotedN(len(got.Noted))
				if len(got.Unclear) > 0 {
					title += " · " + t.Unclear(strings.Join(got.Unclear, " / "))
				}
			}
			if m.page.Peek() == pagePeople && m.peopleTab.Peek() != 4 {
				x := told{text: title, undo: got.Undo}
				if got.Which != nil {
					x.which = *got.Which
					if len(got.Noted) == 0 {
						x.text = ""
					}
				}
				m.told.Set(x)
				return
			}
			x := ui.Toast{Title: title}
			if got.Undo != "" {
				x.Action, x.OnAction = m.T.Undo, func() { m.note(desk.Action{Do: desk.NoteUndo, ID: got.Undo}) }
			}
			m.say(x)
		})
	}()
}

// asks is the question whether two accounts are one person, one at a time.
func (w *webbing) asks() {
	t := w.T.Net
	ui.DynamicOn(func() desk.Alike {
		if l := w.web().Asks; len(l) > 0 && w.peopleTab.Get() != 3 {
			return l[0]
		}
		return desk.Alike{}
	}, func(x desk.Alike) {
		if x.A == "" {
			return
		}
		ui.Row().Style(s.Margin(0, 20, 10, 20), s.Padding(8, 10, 8, 14), s.Gap(10), s.Radius(10), s.Background(quiet), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			ui.Text(t.Same(t.Apps[appOf(x.A)], x.Name, t.Apps[appOf(x.B)], x.Other)).Style(normal, s.Grow(1), s.MinWidth(0))
			if n := ui.Untrack(func() int { return len(w.web().Asks) }) - 1; n > 0 {
				ui.Text(t.MoreAsks(n)).Style(small, s.NoWrap(true))
			}
			button(t.Yes, nil, plain, func() { w.note(desk.Action{Do: desk.NoteLink, ID: x.A, Person: x.B}) }).Label(t.Yes + " " + x.Name).Disabled(w.locked)
			button(t.No, nil, plain, func() { w.note(desk.Action{Do: desk.NotePart, ID: x.A, Person: x.B}) }).Label(t.No + " " + x.Name).Disabled(w.locked)
		})
	})
}

// nicks asks whom a name means that fits several people, one at a time.
func (w *webbing) nicks() {
	t := w.T.Net
	ui.DynamicOn(func() string {
		l := w.web()
		if len(l.Asks) > 0 || w.peopleTab.Get() == 3 {
			return ""
		}
		for _, x := range l.Nicks {
			// Whoever has no name here is no choice.
			if who := slices.DeleteFunc(slices.Clone(x.Who), func(k string) bool { return strings.TrimSpace(w.called(k)) == "" }); len(who) > 0 {
				return x.Text + "\n" + strings.Join(who, "\n")
			}
		}
		return ""
	}, func(all string) {
		if all == "" {
			return
		}
		x := strings.Split(all, "\n")
		ui.Row().Style(s.Margin(0, 20, 10, 20), s.Padding(8, 10, 8, 14), s.Gap(10), s.Radius(10), s.Background(quiet), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			ui.Text(t.WhoIs(x[0])).Style(normal, s.Grow(1), s.MinWidth(0))
			for _, k := range x[1:] {
				button(ui.Untrack(func() string { return w.called(k) }), nil, plain, func() { w.note(desk.Action{Do: desk.NoteNick, ID: k, Text: x[0]}) }).Disabled(w.locked)
			}
			button(t.Nobody, nil, bare, func() { w.note(desk.Action{Do: desk.NoteNick, Text: x[0]}) }).Disabled(w.locked)
		})
	})
}

// which asks when a name is used that was given without saying so.
func (w *webbing) which() {
	t := w.T.Net
	ui.DynamicOn(func() desk.Which { return w.told.Get().which }, func(x desk.Which) {
		if x.Key == "" {
			return
		}
		set := func(what string) func() {
			return func() { w.note(desk.Action{Do: desk.NoteSet, ID: x.Key, Tag: what, Text: x.Text}) }
		}
		ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
			ui.Text(x.Name+" · "+t.WhichWay(x.Text)).Style(normal, s.Grow(1), s.MinWidth(0))
			button(t.ToFace, nil, plain, set("call")).Disabled(w.locked)
			button(t.ToOthers, nil, plain, set("mention")).Disabled(w.locked)
		})
	})
}

// sentenceKey is the key a sentence about "them" is for: that of work first.
func (w *webbing) sentenceKey(id string) string {
	l := w.person(id).Sides
	for _, x := range l {
		if x.App == "lark" {
			return x.Key
		}
	}
	if len(l) > 0 {
		return l[0].Key
	}
	return ""
}

// state is the line above the field: what was just changed, or how far back
// the chats were read.
func (w *webbing) state() string {
	t, l, n := w.T.Net, w.snap.Get().Learning, w.web()
	if x := w.told.Get().text; x != "" {
		return x
	}
	if l.On && !n.Whole && !n.Back.IsZero() {
		return t.Back(n.Back)
	}
	return t.Calm
}

// speak is where one sentence is enough.
func (w *webbing) speak() {
	t := w.T.Net
	text := ui.NewSignal("")
	send := func() {
		if v := strings.TrimSpace(text.Peek()); v != "" {
			w.note(desk.Action{Do: desk.NoteSay, Text: v, Person: ui.Untrack(func() string { return w.sentenceKey(w.chosen.Get()) })})
			text.Set("")
		}
	}
	line()
	ui.Column().Style(s.Padding(10, 20, 14, 20), s.Gap(8), s.NoShrink(true)).Children(func() {
		w.which()
		ui.Row().Style(s.Gap(8), s.MinHeight(22), s.Align(s.Center)).Children(func() {
			ui.Text(w.state).Style(small, oneLine)
			ui.DynamicOn(func() string { return w.told.Get().undo }, func(id string) {
				if id == "" {
					return
				}
				ui.ButtonBase().Label(w.T.Undo).OnClick(func() { w.note(desk.Action{Do: desk.NoteUndo, ID: id}) }).Style(s.Padding(1, 6), s.Radius(6), s.Hover(s.Background(quiet))).Children(func() {
					ui.Text(w.T.Undo).Style(s.FontSize(12), s.FontWeight(s.Semibold), s.TextColor(accent), s.NoWrap(true))
				})
			})
			ui.Box().Style(s.Grow(1))
		})
		ui.Row().Style(s.Gap(8)).Children(func() {
			ui.TextInput(text).Placeholder(t.Say).OnSubmit(send).Label(t.Say).Disabled(w.locked).Style(s.Grow(1), s.MinWidth(0), s.Height(38), s.FontSize(13), s.Radius(10), s.Background(paper))
			button(t.NoteIt, nil, primary, send).Style(s.Height(38), s.Padding(0, 16)).Disabled(func() bool { return w.locked.Get() || strings.TrimSpace(text.Get()) == "" })
		})
	})
}

// basis is what a message to somebody is written by: where they are, and how
// the user writes to them.
func (m *Model) basis(key string) string {
	t, x := m.T.Net, find(m.web().People, func(k desk.Known) bool { return k.Side(key).Key != "" }).Side(key)
	var out []string
	for _, what := range []string{"title", "city", "near", "tone"} {
		p := x.Of(what)
		if p.Text == "" {
			continue
		}
		text := cmp.Or(map[string]map[string]string{"tone": t.Tones, "near": t.Place}[what][p.Text], p.Text)
		if !p.Sure {
			text = m.T.Guessed(text)
		}
		out = append(out, text)
	}
	if len(out) == 0 {
		return t.WrittenBy + t.WrittenNone
	}
	return t.WrittenBy + dotted(out...)
}

// writtenBy is that line under a message that waits, with the way to change
// it and to have the message written anew.
func (m *Model) writtenBy(a desk.Ask) {
	t := m.T.Net
	ui.Row().Style(s.Padding(0, 16, 12, 60), s.Gap(4), s.Margin(-6, 0, 0, 0)).Children(func() {
		ui.ButtonBase().Label(t.SeeCard).Tooltip(t.SeeCard).OnClick(func() {
			m.jump(func() {
				m.openCard = find(m.web().People, func(k desk.Known) bool { return k.Side(a.Who).Key != "" }).ID
				m.peopleTab.Set(0)
				m.leadTo(pagePeople)
			})
		}).Style(s.MinWidth(0), s.Padding(3, 6), s.Radius(6), s.Hover(s.Background(quiet))).Children(func() {
			ui.Text(func() string { return m.basis(a.Who) }).Style(small, oneLine)
		})
		button(t.Rewrite, nil, bare, func() { m.note(desk.Action{Do: desk.NoteRewrite, ID: a.ID}) }).Disabled(m.locked)
	})
}

// appOf is the platform of an account's key.
func appOf(key string) string {
	if app, _, ok := strings.Cut(key, ":"); ok {
		return app
	}
	return "lark"
}

// since is how long ago a day like 2026-12-28 was, in a word.
func (w *webbing) since(day string) string {
	d, err := time.ParseInLocation("2006-01-02", day, time.Local)
	if err != nil {
		return ""
	}
	y, m, n := w.now.Get().Date()
	return w.T.Net.Day(max(0, int(math.Round(time.Date(y, m, n, 0, 0, 0, 0, time.Local).Sub(d).Hours()/24))))
}

// terms is how much the user talks to somebody, in a sentence.
func (w *webbing) terms(k desk.Known) string {
	t := w.T.Net
	together := ""
	if k.Groups > 0 {
		together = t.Together(k.Groups)
	}
	switch x := k.Talk; {
	case x == nil:
		return together
	case x.Days > 0:
		return t.Talked(x.Days, w.since(x.Last))
	case x.Last != "":
		return t.LastTalk(w.since(x.Last))
	case x.Group != "":
		return t.InGroups(w.since(x.Group))
	case k.Side(k.ID).App != "" && x.Ring == 2:
		return "" // somebody of the audience
	case together != "":
		return t.NeverBut(k.Groups)
	}
	return t.NeverTalked
}

// rung is one in the way up from somebody. sure is about the step to them.
type rung struct {
	id, name string
	sure     bool
}

// chain is somebody, their boss, the boss of that one and so on.
func (w *webbing) chain(id string) []rung {
	out := []rung{{id, w.person(id).Name, true}}
	for _, x := range tied(w.web().People, w.web().Me).above(id) {
		name := w.T.Net.Me
		if x.to != "me" {
			name = w.person(x.to).Name
		}
		out = append(out, rung{x.to, name, x.sure})
	}
	return out
}

// uncounted says why nobody has a ring yet.
func (w *webbing) uncounted(n desk.Net) string {
	return map[string]string{"counting": w.T.Net.Counting, "off": w.T.Net.CountOff}[n.Counted.State]
}

// ringName is what stands on a ring, and over those of it in the list.
func (w *webbing) ringName(ring int, n desk.Net) string {
	switch {
	case ring == ringLeft:
		return w.T.Net.Left
	case ring == 1 && n.Counted.Often > 0:
		return w.T.Net.OftenIs(n.Counted.Often)
	case ring == 0 && n.Counted.State == "done":
		return w.T.Net.NotCounted
	}
	return w.T.Net.Rings[ring]
}

func (w *webbing) circleName(c desk.Circle) string {
	return map[desk.Circle]string{"": w.T.Net.All, desk.Work: w.T.Net.Work, desk.Life: w.T.Net.Life, desk.Fans: w.T.Net.Fans, desk.Unsorted: w.T.Hide.Unsorted}[c]
}

// hides tells whether the people of an app are left out.
func (m *Model) hides(a desk.App) bool {
	return slices.ContainsFunc(m.web().Readings, func(r desk.Reading) bool { return r.App == a && r.Why == "hidden" })
}

func (w *webbing) choose(id string) {
	w.edit.Set("")
	if w.chosen.Peek() == id {
		id = ""
	}
	w.chosen.Set(id)
}

// trust is the tags and the trust that on-call goes by, as before this page.
func (w *webbing) trust(x desk.Side) {
	id := strings.TrimPrefix(x.Key, "wechat:")
	now := func() desk.Contact { return w.contactOf(id) }
	ui.Show(func() bool { return now().ID != "" }, func() {
		c := ui.Untrack(now)
		ui.Row().Style(s.Gap(6), s.Wrap(true), s.Padding(4, 0)).Children(func() {
			ui.For(func() []desk.Tag { return now().Tags }, func(g desk.Tag) string { return fmt.Sprint(g) }, w.chip)
			if c.App == desk.Lark {
				button(w.T.Tags, icons.Tag, bare, nil).Disabled(w.locked).Label(w.T.Tags + " " + c.Name).Menu(func(menu *ui.Menu) {
					has := ui.Untrack(now).Tags
					for _, tag := range w.tags() {
						g := find(has, func(y desk.Tag) bool { return y.Text == tag })
						do := desk.Action{Do: desk.AddTag, ID: c.ID, App: c.App, Name: c.Name, Tag: tag}
						if g.Sure {
							do = desk.Action{Do: desk.Wrong, ID: g.ID}
						} else if g.ID != "" {
							do = desk.Action{Do: desk.Right, ID: g.ID}
						}
						menu.Item(tag).Checked(g.Sure).OnClick(func() { w.Do(do) })
					}
				})
			}
		})
		ui.Row().Style(s.Gap(8), s.Padding(2, 0)).Children(func() {
			ui.Text(w.T.TrustPerson).Style(small, s.Grow(1))
			w.toggle(w.T.TrustPerson+" "+c.Name, func() bool { return now().Trusted }, func(on bool) {
				do := desk.Distrust
				if on {
					do = desk.Trust
				}
				w.Do(desk.Action{Do: do, ID: c.ID, App: c.App, Name: c.Name})
			})
		})
	})
}

func (w *webbing) accounts(now func() desk.Known) {
	t := w.T.Net
	ui.Column().Style(s.Gap(4), s.NoShrink(true)).Children(func() {
		head(t.Accounts)
		ui.For(func() []desk.Handle { return now().Accounts }, func(h desk.Handle) string { return fmt.Sprint(h, len(now().Accounts)) }, func(h desk.Handle) {
			ui.Row().Style(s.Gap(8), s.MinHeight(30)).Children(func() {
				ui.Text(t.Apps[h.App]).Style(small, s.Width(92), s.NoShrink(true))
				ui.Text(h.Name).Style(s.FontSize(12.5), s.Grow(1), s.MinWidth(0), s.Padding(0, 6), oneLine).Selectable()
				if len(ui.Untrack(now).Accounts) > 1 {
					button(t.Unlink, nil, bare, func() { w.note(desk.Action{Do: desk.NoteUnlink, ID: h.Key}) }).Label(t.Unlink + " " + t.Apps[h.App]).Disabled(w.locked)
				}
			})
		})
		// Of the chat apps only those in use; the others are not connected at all.
		where := ui.Untrack(func() []string {
			return slices.DeleteFunc([]string{"wechat", "dingtalk", "slack", "telegram", "whatsapp", "douyin", "xiaohongshu", "weibo", "discord", "github", "mail"}, func(x string) bool {
				return (x == "mail" || slices.Contains(desk.Apps, desk.App(x))) && !w.linked(bond(x))
			})
		})
		app, name := ui.NewSignal(where[0]), ui.NewSignal("")
		send := func() {
			if v := strings.TrimSpace(name.Peek()); v != "" {
				w.note(desk.Action{Do: desk.NoteLink, ID: ui.Untrack(now).Accounts[0].Key, Tag: app.Peek(), Text: v})
				name.Set("")
			}
		}
		ui.Text(t.Link).Style(small, s.Margin(6, 0, 0, 0))
		ui.Row().Style(s.Gap(6)).Children(func() {
			ui.SelectNamed(app, where, func(x string) string { return t.Apps[x] }).Label(t.Accounts).Disabled(w.locked).Style(s.Width(104))
			ui.TextInput(name).Placeholder(t.LinkName).OnSubmit(send).Label(t.LinkName).Disabled(w.locked).Style(s.Grow(1), s.MinWidth(0), s.Height(30), s.FontSize(12.5))
			iconButton(icons.Plus, t.Link, send).Disabled(func() bool { return w.locked.Get() || strings.TrimSpace(name.Get()) == "" })
		})
	})
}
