package view

import (
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// mailbox is never nil, so that the page can stay open while the service
// restarts as an older one.
func (m *Model) mailbox() desk.Mailbox {
	if b := m.snap.Get().Mail; b != nil {
		return *b
	}
	return desk.Mailbox{}
}

// mail is what the sessions wait for in the mailboxes. The mails themselves
// are read in a mail program, not here.
func (m *Model) mail() {
	t := m.T
	of := func() []desk.Mail { return m.mailbox().Items }
	column(t.Mail, nil)
	sheet(func() {
		ui.DynamicOn(func() string { return m.mailbox().Trouble }, func(why string) {
			if why == "" {
				return
			}
			ui.Row().Style(s.Padding(10, 14), s.Gap(10), s.Radius(10), s.Background(amberTint), s.Align(s.Center), s.NoShrink(true)).Children(func() {
				ui.Icon(icons.CircleAlert).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
				if why == "stopped" {
					ui.Text(t.MailStopped).Style(small, s.TextColor(s.Palette.Text), s.Grow(1), s.MinWidth(0))
					button(t.MailStart, nil, plain, func() { m.Do(desk.Action{Do: desk.MailStart}) }).Disabled(m.locked)
				} else {
					ui.Text(t.MailUnread).Style(small, s.TextColor(s.Palette.Text), s.Grow(1), s.MinWidth(0))
				}
			})
		})
		ui.Show(func() bool { return len(of()) == 0 }, func() { nothing(icons.Mail, t.NoMail, t.NoMailSub, nil) })
		ui.Show(func() bool { return len(of()) > 0 }, func() {
			section(t.MailWaits, func() {
				ui.For(of, func(x desk.Mail) string { return x.ID }, func(x desk.Mail) {
					between(func() bool { l := of(); return len(l) == 0 || l[0].ID == x.ID })
					m.waits(x)
				})
			})
			ui.Text(t.MailSub).Style(small, s.Padding(0, 4))
		})
	})
}

func (m *Model) waits(x desk.Mail) {
	t := m.T
	title := x.Subject
	if x.New {
		title = t.NewMail(x.Who, x.Subject)
	} else if title == "" {
		title = t.NoSubject
	}
	ui.Row().Style(row).Children(func() {
		look := toneQuiet
		if x.Answers > 0 {
			look = toneGood
		}
		glyph(icons.Mail, look, 32)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(title).Style(strong, oneLine)
			ui.Text(func() string {
				var who, last string
				if !x.New && x.Who != "" {
					who = t.MailWith(x.Who)
				}
				if x.Answers > 0 && !x.Last.IsZero() {
					last = t.MailCame(x.Answers, m.ago(x.Last)())
				} else if x.New {
					last = t.MailNotYet
				} else if x.Answers == 0 {
					last = t.MailNone
				}
				return dotted(who, last)
			}).Style(small, oneLine)
			ui.Text(func() string {
				left := t.MailLeft(x.Until.Sub(m.now.Get()))
				if x.Once {
					left = t.MailOnce(left)
				}
				return dotted(t.MailWakes(x.From), left)
			}).Style(small, oneLine)
		})
		if x.CanOpen {
			iconButton(icons.SquareTerminal, t.OpenSession+" "+x.From, func() { m.Do(desk.Action{Do: desk.OpenSession, ID: x.Owner}) })
		}
		button(t.MailStop, nil, plain, func() { m.Do(desk.Action{Do: desk.Unwatch, ID: x.ID, Name: x.From}) }).Label(t.MailStop + " " + title).Disabled(m.locked)
	})
}
