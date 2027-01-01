package view

import (
	"strconv"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/leeguooooo/shikigami/app/icons"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

// originOf says where something comes from: the app and the chat, who said it,
// when, and whose words these are. What is not known is left out.
func (m *Model) originOf(o desk.Whence) string {
	t := m.T.Memory.Whence
	app := m.T.Net.Apps[o.App]
	switch o.App {
	case "claude":
		app = "Claude Code"
	case "codex":
		app = "Codex"
	}
	kind := map[string]string{"report": t.Report, "import": t.Brought, "mail": m.T.Net.Apps["mail"]}[o.Kind]
	if o.Kind == "recording" && app == "" {
		app = m.T.Memory.Kind[o.Kind]
	}
	who := o.Who
	if who == "me" {
		who = t.Me
	} else if who == o.Name {
		who = ""
	}
	at := ""
	if t := o.At.Local(); !o.At.IsZero() {
		if at = words.Clock(t); t.Format(time.DateOnly) != m.now.Get().Local().Format(time.DateOnly) {
			at = words.DateOf(m.T.Locale, t) + " " + at
		}
	}
	if at != "" && o.Exact != nil && !*o.Exact {
		at = t.About(at)
	}
	place, made := o.Place, t.Made[o.Made]
	if o.Kind == "recording" {
		if place == "" {
			place = t.Nowhere
		}
		if o.Made == "ai" {
			made = t.Heard
		}
	}
	return dotted(app, kind, o.Name, who, at, place, made)
}

// whence is the first of them in one line, and how many more there are.
func (m *Model) whence(list []desk.Whence) string {
	if len(list) == 0 {
		return ""
	}
	text := m.originOf(list[0])
	if n := len(list) - 1; n > 0 {
		text = dotted(text, m.T.Memory.Whence.More(n))
	}
	return text
}

// originKey tells one list of them from another.
func originKey(list []desk.Whence) string {
	if len(list) == 0 {
		return ""
	}
	return list[0].Kind + list[0].Ref + list[0].Name + list[0].At.String() + strconv.Itoa(len(list))
}

// originLine is that under something in a list.
func (m *Model) originLine(list []desk.Whence) {
	if len(list) > 0 {
		ui.Text(func() string { return m.whence(list) }).Style(s.FontSize(labelPt), s.LineHeight(1.4), s.TextColor(s.Palette.TextMuted), oneLine).TooltipTruncated()
	}
}

// toOrigin goes back to where it was said or written, or is nil where there is
// no way.
func (m *Model) toOrigin(o desk.Whence) (label string, do func()) {
	switch o.Kind {
	case "chat":
		if app, id, ok := strings.Cut(o.Ref, ":"); ok && m.chatOpens(desk.App(app)) && m.T.OpenChat[desk.App(app)] != "" {
			return m.T.OpenChat[desk.App(app)], func() { m.Do(desk.Action{Do: desk.OpenChat, ID: id, App: desk.App(app), Name: o.Name}) }
		}
	case "session":
		if o.ID != "" {
			return m.T.Open, func() { m.openHit(desk.Hit{Kind: o.Kind, Ref: o.ID, Title: o.Name}) }
		}
	case "recording":
		return m.T.Open, func() { m.openHit(desk.Hit{Kind: o.Kind, Ref: o.Ref, Title: o.Name}) }
	case "note":
		return m.T.Memory.CopyPath, func() { m.openHit(desk.Hit{Kind: o.Kind, Ref: o.Ref, Title: o.Name}) }
	case "report":
		if o.Ref != "" {
			return m.T.Open, func() { m.jump(func() { m.leadTo(pageDaily); m.Day(o.Ref) }) }
		}
	}
	return "", nil
}

// cameFrom are all the places something comes from, each with the way back.
func (m *Model) cameFrom(list func() []desk.Whence) {
	key := func(o desk.Whence) string { return strings.Join([]string{o.Kind, o.Ref, o.Name, o.At.String()}, "\n") }
	ui.Show(func() bool { return len(list()) > 0 }, func() {
		section(m.T.Memory.Whence.From, func() {
			ui.For(list, key, func(o desk.Whence) {
				between(func() bool { l := list(); return len(l) == 0 || key(l[0]) == key(o) })
				ui.Row().Style(row, s.Padding(8, 12), s.Gap(8)).Children(func() {
					ui.Text(func() string { return m.originOf(o) }).Style(small, s.Grow(1), s.MinWidth(0)).Selectable()
					if label, do := m.toOrigin(o); do != nil {
						iconButton(icons.ExternalLink, dotted(label, o.Name), do)
					}
				})
			})
		})
	})
}
