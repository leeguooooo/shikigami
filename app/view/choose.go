package view

import (
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// abcd names the choices of a question, as in the chat message.
const abcd = "ABCD"

func picksOf(a desk.Ask) []string {
	if a.Picks == "" {
		return nil
	}
	l := strings.Split(a.Picks, "\n")
	return l[:min(len(l), len(abcd))]
}

// picks is a button for each choice, over the whole width, as the words of one
// may take several lines.
func (m *Model) picks(a desk.Ask, off func() bool, say func(string)) {
	ui.Column().Style(s.Gap(6)).Children(func() {
		for i, p := range picksOf(a) {
			letter, best := abcd[i:i+1], a.Best == i+1
			look := s.Background(quiet)
			if best {
				look = s.Background(accentTint)
			}
			high := float32(34)
			if onPhone {
				high = 44
			}
			ui.ButtonBase().Label(letter+". "+p).OnClick(func() { say(letter) }).Disabled(off).
				Style(s.Direction(s.Horizontal), s.Align(s.Center), s.Gap(10), s.MinHeight(high), s.Padding(6, 12), s.Radius(10), look, s.Hover(s.Opacity(0.8))).Children(func() {
				ui.Text(letter).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(accent), s.NoShrink(true))
				ui.Text(p).Style(normal, s.Grow(1), s.MinWidth(0))
				if best {
					ui.Text(m.T.Board.Advised).Style(small, s.TextColor(accent), s.NoWrap(true), s.NoShrink(true))
				}
			})
		}
	})
}

// decision is what a session waits for the user to say: one sentence, its
// choices, and a line for anything else. Where it went ahead with what it
// advised, that is said, and the choices come up to change it.
func (m *Model) decision(a desk.Ask) {
	t, l := m.T.Board, picksOf(a)
	took := a.Took > 0 && a.Took <= len(l)
	say := func(text string) {
		if text = strings.TrimSpace(text); text != "" {
			m.Do(desk.Action{Do: desk.Reply, ID: a.ID, Name: a.From, Text: text})
		}
	}
	change := ui.NewSignal(!took)
	keep := func() {
		button(t.Fine, nil, plain, func() { say(abcd[a.Took-1 : a.Took]) }).Label(t.Fine + " " + a.Question).Disabled(m.locked)
		ui.Show(func() bool { return !change.Get() }, func() {
			button(t.Change, nil, plain, func() { change.Set(true) }).Label(t.Change + " " + a.Question).Disabled(m.locked)
		})
	}
	left := float32(60)
	if onPhone {
		left = 16
	}
	ui.Column().Children(func() {
		ui.Row().Style(row).Children(func() {
			if took {
				glyph(icons.Check, toneGood, 32)
			} else {
				glyph(icons.SquareTerminal, toneWait, 32)
			}
			ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
				ui.Text(a.Question).Style(strong)
				ui.Text(func() string { return dotted(a.From, m.ago(a.At)(), t.Next(a.Next)) }).Style(small)
				if took {
					ui.Text(t.Took(abcd[a.Took-1:a.Took]+". "+l[a.Took-1])).Style(small, s.TextColor(green))
				}
			})
			if took && !onPhone {
				keep()
			} else if !took && a.CanOpen && m.sessionOpens() {
				iconButton(icons.SquareTerminal, m.T.OpenSession, func() { m.Do(desk.Action{Do: desk.OpenSession, ID: a.ID}) })
			}
		})
		if took && onPhone { // beside the words there is no room
			ui.Row().Style(s.Gap(8), s.Padding(0, 16, 12, 60)).Children(keep)
		}
		live := func() bool { return a.CodeText != "" && m.now.Get().Before(a.CodeTill) }
		ui.Show(live, func() { m.shownCode(a, left) })
		if a.Making {
			ui.Text(t.Making).Style(small, s.Padding(0, 16, 14, 60))
			return
		}
		ui.Show(func() bool { return change.Get() && !live() }, func() {
			ui.Column().Style(s.Padding(0, 16, 12, left), s.Gap(8)).Children(func() {
				if len(l) > 0 {
					m.picks(a, m.locked.Get, say)
				}
				draft := m.answer(a.ID)
				ui.Row().Style(s.Gap(8), s.Align(s.End)).Children(func() {
					ui.TextArea(draft).Lines(1, 5).Placeholder(t.Answer).Label(t.Answer+" "+a.From).
						Style(s.Grow(1), s.MinWidth(0), s.MinHeight(0), s.FontSize(13))
					button(t.Send, icons.Send, plain, func() { say(draft.Peek()) }).Label(t.Send + " " + a.From).
						Disabled(func() bool { return m.locked.Get() || strings.TrimSpace(draft.Get()) == "" })
				})
			})
		})
	})
}

// shownCode is a code that is good for a few minutes. It goes when its time is over.
func (m *Model) shownCode(a desk.Ask, left float32) {
	t := m.T.Board
	ui.Column().Style(s.Padding(0, 16, 14, left), s.Gap(6), s.Align(s.Start)).Children(func() {
		if a.CodeQR {
			code(a.CodeText, 200)
		} else {
			ui.Text(a.CodeText).Style(s.FontSize(20), s.FontWeight(s.Semibold), digits).Selectable()
		}
		ui.Row().Style(s.Gap(10), s.Align(s.Center)).Children(func() {
			ui.Text(func() string { return t.Till(max(1, int((a.CodeTill.Sub(m.now.Get())+59*time.Second)/time.Minute))) }).Style(small)
			button(t.CopyCode, nil, plain, func() { clip(a.CodeText) }).Label(t.CopyCode + " " + a.Question)
		})
	})
}

// chooseCard is the same on the island. Without choices, or for other words,
// the Overview has the line to write in.
func (x *Island) chooseCard(a desk.Ask) {
	t := x.m.T
	home := func() { x.rest(); x.Open(pageHome, "") }
	x.top(icons.SquareTerminal, toneWait, a.From, t.Island.Awaits, a.At, home)
	said(func() {
		ui.Text(a.Question).Style(normal)
		ui.Text(t.Board.Next(a.Next)).Style(small)
	})
	x.m.picks(a, x.stuck, func(text string) {
		x.act(desk.Action{Do: desk.Reply, ID: a.ID, Name: a.From, Text: text}, func() { x.next(a.ID) })
	})
	buttons(func() { big(t.Board.Answer, plain, home) })
}
