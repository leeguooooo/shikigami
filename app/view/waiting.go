package view

import (
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// KeptWaits is where a phone puts the list of who waits, for when the Mac
// cannot be reached.
type KeptWaits interface {
	Load() (list []desk.Wait, at time.Time)
	Save(list []desk.Wait, at time.Time)
	Clear()
}

func waitsOf(list []desk.Wait, idle bool) []desk.Wait {
	return slices.DeleteFunc(slices.Clone(list), func(w desk.Wait) bool { return (w.Idle != "") != idle })
}

// toWaits and toAll open the page of chats at one of its lists.
func (m *Model) toWaits() { m.toChats(0, spotWaits) }
func (m *Model) toAll()   { m.toChats(1, spotAll) }

func (m *Model) toChats(tab int, spot string) {
	m.jump(func() {
		m.leadTo(pageChats)
		m.chatTab.Set(tab)
		m.spot.Set(spot)
	})
}

// waitKey changes with a new message, and with each step of the answer.
func waitKey(w desk.Wait) string {
	k := string(w.App) + w.Account + w.ID + w.At.String() + w.Idle
	if w.Shut {
		k += "shut"
	}
	if g := w.Given; g != nil {
		k += g.Name + g.At.String() + g.State + g.Session
	}
	if a := w.Answer; a != nil {
		k += a.ID + a.State + a.Trouble
		if a.Alike {
			k += "alike"
		}
	}
	if g := w.Greeting; g != nil {
		k += "greeting" + strconv.FormatBool(g.Mass) + strconv.FormatBool(g.Unnamed)
	}
	return k
}

// waitLine is all that the Overview says of it.
func (m *Model) waitLine() {
	n := func() int { x := m.snap.Get(); return len(x.Decide) + len(waitsOf(x.Waiting, false)) }
	ui.Show(func() bool { return n() > 0 }, func() {
		ui.Row().Style(card, row).Children(func() {
			ui.Icon(icons.MessagesSquare).Style(s.Width(16), s.Height(16), s.TextColor(accent), s.NoShrink(true))
			ui.Text(func() string { return m.T.Waits.Many(n()) }).Style(strong, s.Grow(1), s.MinWidth(0))
			button(m.T.Waits.See, nil, plain, m.toWaits)
		})
	})
}

// whoWaits is who waits for the user's answer, in every chat app. First come
// those whose question has options to pick.
func (m *Model) whoWaits() {
	m.decideFor()
	m.greetings()
	m.waitList(func() []desk.Wait { return greeted(m.snap.Get().Waiting, false) }, false)
	ui.Show(func() bool { x := m.snap.Get(); return len(x.Decide)+len(x.Waiting) == 0 }, func() {
		nothing(icons.MessagesSquare, m.T.Waits.None, m.T.Waits.NoneSub, nil)
	})
}

// keptWaits is the list as the phone saw it last. Nothing can be done with it.
func (m *Model) keptWaits(list []desk.Wait, at time.Time) {
	m.column(m.T.Chats, nil)
	m.sheet(func() {
		ui.Row().Style(s.Padding(10, 14), s.Gap(10), s.Radius(10), s.Background(quiet), s.NoShrink(true)).Children(func() {
			ui.Icon(icons.Unplug).Style(s.Width(16), s.Height(16), s.TextColor(gray), s.NoShrink(true))
			ui.Text(func() string { return m.T.Waits.Old(m.ago(at)()) }).Style(small, s.Grow(1), s.MinWidth(0))
			button(m.T.Failures[desk.Far].Fix, nil, bare, m.Reload)
		})
		m.waitList(func() []desk.Wait { return list }, true)
		if len(list) == 0 {
			nothing(icons.MessagesSquare, m.T.Waits.None, "", nil)
		}
	})
}

func (m *Model) waitList(all func() []desk.Wait, old bool) {
	t := m.T.Waits
	rows := func(idle bool) {
		of := func() []desk.Wait { return waitsOf(all(), idle) }
		ui.For(of, waitKey, func(w desk.Wait) {
			between(func() bool { l := of(); return len(l) == 0 || waitKey(l[0]) == waitKey(w) })
			m.waitRow(w, old)
		})
	}
	ui.Show(func() bool { return len(waitsOf(all(), false)) > 0 }, func() {
		ui.Column().Style(card).Children(func() { rows(false) })
	})
	open := ui.NewSignal(false)
	ui.Show(func() bool { return len(waitsOf(all(), true)) > 0 }, func() {
		ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
			ui.Row().Children(func() {
				ui.DynamicOn(open.Get, func(on bool) {
					icon := icons.ChevronRight
					if on {
						icon = icons.ChevronDown
					}
					button(func() string { return t.Idle(len(waitsOf(all(), true))) }, icon, bare, func() { open.Set(!on) })
				})
			})
			ui.Show(open.Get, func() { ui.Column().Style(card).Children(func() { rows(true) }) })
		})
	})
}

func (m *Model) waitRow(w desk.Wait, old bool) {
	t, c := m.T.Waits, desk.Chat{ID: w.ID, App: w.App, Account: w.Account, Name: w.Name, Scope: w.Scope, Who: w.Peer}
	said := w.Text
	if said == "" {
		kinds := m.T.WeCom.Kinds
		if said = kinds[w.Type]; said == "" {
			said = kinds["other"]
		}
	}
	if w.Who != "" {
		said = w.Who + ": " + said
	}
	open, kind, why := w.Idle == "" && !old, func() string { return m.T.Kind(w.App, w.Scope) }, t.Why[w.Idle]
	if w.Moment != nil {
		kind = func() string { return t.Moments }
		if w.Idle == "dropped" {
			why = t.PutAway
		}
	}
	buttons := func() {
		if open && w.Answer == nil && !w.Shut {
			button(t.Write, nil, plain, m.draftFor(w)).Label(t.Write + " " + w.Name).Disabled(m.locked)
		}
		if open && (w.Answer == nil || w.Answer.State == "draft") {
			skip := func(word string) {
				button(word, nil, bare, m.about(c, desk.NoAnswer)).Label(word + " " + w.Name).Disabled(m.locked)
			}
			if w.Moment == nil || w.Answer == nil {
				skip(t.Skip)
				return
			}
			// Whether they answered there cannot be seen from here.
			ui.DynamicOn(m.copied(w.Answer.ID).Get, func(on string) {
				if on != "" || w.Answer.Trouble == "unsure" {
					skip(t.Answered)
				} else {
					skip(t.Skip)
				}
			})
		}
	}
	ui.Row().Style(row).Children(func() {
		m.likeness(c, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(w.Name).Style(strong, oneLine)
			ui.Text(func() string { return dotted(m.ago(w.From)(), kind(), w.Account, why) }).Style(small, oneLine)
			if x := w.Moment; x != nil {
				if x.Post != "" {
					ui.Text(t.Post(x.Post)).Style(small, s.MaxLines(2))
				}
				if x.Mine {
					ui.Text(t.ToMine).Style(small, oneLine)
				}
			}
			ui.Text(said).Style(normal, s.MaxLines(3)).Selectable()
			if note := m.greetNote(w); note != "" {
				ui.Text(note).Style(small)
			}
			if open && w.Given != nil {
				m.givenTo(*w.Given)
			}
			if open && w.Answer != nil {
				m.answering(w, *w.Answer)
			}
			if onPhone && open { // no room beside it
				ui.Row().Style(s.Gap(8), s.Margin(6, 0, 0, 0), s.Wrap(true)).Children(buttons)
			}
		})
		if m.chatOpens(w.App) && w.Moment == nil {
			iconButton(icons.ExternalLink, m.T.OpenChat[w.App]+" "+w.Name, m.about(c, desk.OpenChat))
		}
		if !onPhone {
			buttons()
		}
	})
}

// givenTo says which session got what they wrote. A click shows that
// one, on the Mac it runs on.
func (m *Model) givenTo(g desk.Given) {
	line := func() ui.Element {
		return ui.Text(func() string {
			at := g.At.Local()
			when := at.Format("15:04")
			if at.Format(time.DateOnly) != m.now.Get().Local().Format(time.DateOnly) {
				when = m.T.Dates.Day(at) + " " + when
			}
			return m.T.Waits.Given(when, g.Name) + m.T.Waits.Now[g.State]
		}).Style(small, s.MaxLines(2))
	}
	if !m.sessionOpens() || g.Session == "" {
		line()
		return
	}
	ui.ButtonBase().Label(strings.TrimSpace(m.T.OpenSession+" "+g.Name)).Tooltip(m.T.OpenSession).
		OnClick(func() { m.Do(desk.Action{Do: desk.OpenSession, ID: g.Session}) }).
		Style(s.MinWidth(0), s.AlignSelf(s.Start), s.MaxWidth(s.Percent(100)), s.Justify(s.Start)).
		Children(func() { line().Style(s.Hover(s.Underline(true))) })
}

// putCopy is replaced in tests, where there is no clipboard.
var putCopy = func(text string) { mygo.Clipboard.WriteText(text) }

// copied is set once the user copied this answer to a comment.
func (m *Model) copied(answer string) *ui.Signal[string] { return m.answer("copied " + answer) }

// answering is the answer below what they wrote: the AI writes, the user
// changes and sends it, and for ten seconds they can take it back.
func (m *Model) answering(w desk.Wait, a desk.Answer) {
	t := m.T.Waits
	do := func(v desk.Verb, text string) {
		m.Do(desk.Action{Do: v, ID: w.ID, App: w.App, Name: w.Name, Text: text})
	}
	ui.Column().Style(s.Gap(6), s.Margin(6, 0, 0, 0)).Children(func() {
		switch a.State {
		case "writing":
			ui.Text(t.Writing).Style(small)
		case "sending":
			ui.Text(a.Text).Style(normal).Selectable()
			ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				button(t.Undo, nil, plain, func() { do(desk.UndoIt, "") }).Label(t.Undo + " " + w.Name).Disabled(m.locked)
				ui.Text(t.Soon).Style(small, s.MinWidth(0))
			})
		case "queued":
			ui.Text(a.Text).Style(normal).Selectable()
			ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				button(t.Undo, nil, plain, func() { do(desk.UndoIt, "") }).Label(t.Undo + " " + w.Name).Disabled(m.locked)
				ui.Text(m.T.Greet.Queued).Style(small, s.MinWidth(0))
			})
		case "out":
			ui.Text(a.Text).Style(normal).Selectable()
			ui.Text(t.Going).Style(small)
		case "draft":
			draft := m.answer(a.ID)
			if draft.Peek() == "" {
				draft.Set(a.Text)
			}
			note := t.Trouble[a.Trouble]
			unsure := w.Moment != nil && a.Trouble == "unsure"
			if unsure {
				note = t.MaybeOut
			}
			if note == "" && a.Text == "" {
				note = t.NoDraft(a.Why)
			}
			if note != "" {
				ui.Text(note).Style(small).Selectable()
			}
			written := func() string { return strings.TrimSpace(draft.Get()) }
			ui.TextArea(draft).Lines(1, 8).Placeholder(t.Own).Label(t.Own+" "+w.Name).
				Style(s.Width(s.Fill), s.MinHeight(0), s.FontSize(13))
			ui.Row().Style(s.Gap(8), s.Wrap(true)).Children(func() {
				send := w.Moment == nil || w.Moment.Send && !unsure
				if send {
					button(t.Send, icons.Send, primary, func() {
						if text := ui.Untrack(written); w.Greeting != nil {
							m.Do(desk.Action{Do: desk.GreetSend, Text: desk.GreetList([]desk.Greet{{ID: w.ID, App: w.App, Text: text}})})
						} else {
							do(desk.SendIt, text)
						}
					}).Label(t.Send + " " + w.Name).
						Disabled(func() bool { return m.locked.Get() || written() == "" })
				}
				if w.Moment != nil {
					look := primary
					if send {
						look = plain
					}
					button(t.Copy, icons.Copy, look, func() {
						putCopy(ui.Untrack(written))
						m.copied(a.ID).Set("yes")
						m.say(ui.Toast{Title: m.T.Daily.Copied})
					}).Label(t.Copy + " " + w.Name).Disabled(func() bool { return written() == "" })
				}
				if !unsure { // it may be there already: no second one
					button(t.Again, nil, bare, m.draftFor(w)).Label(t.Again + " " + w.Name).Disabled(m.locked)
				}
			})
		}
	})
}

// keep has a phone remember the list, when it changed or after a while.
func (m *Model) keep(list []desk.Wait) {
	if m.KeptWaits == nil || m.Demo || list == nil {
		return
	}
	if was, at := m.KeptWaits.Load(); time.Since(at) < time.Minute && slices.EqualFunc(was, list, func(a, b desk.Wait) bool { return a.ID == b.ID && a.At.Equal(b.At) && a.Idle == b.Idle }) {
		return
	}
	// Nothing can be sent from there, so no draft is kept, nor what a session did
	// back then.
	list = slices.Clone(list)
	for i := range list {
		list[i].Answer, list[i].Given = nil, nil
	}
	m.KeptWaits.Save(list, time.Now())
}
