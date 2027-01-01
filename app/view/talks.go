package view

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/mobile"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// What the page of chats can show beside the chats of one session, which goes
// by its address, and those of desk.OnCall.
const (
	spotAll    = ""
	spotWaits  = "/waits"
	spotNobody = "/nobody"
	spotPast   = "/past" // the search of all sessions
)

// carried is a chat, or a matter in one, on its way to another session.
type carried struct {
	do       desk.Verb
	id, name string
	app      desk.App
	from     string
}

func (w carried) tag() string {
	if w.do == desk.GiveThing {
		return "thing"
	}
	return ""
}

// handOf is the address of a session.
func handOf(x desk.Thread) string {
	switch {
	case len(x.ID) < 36:
		return x.ID
	case x.Agent == "codex":
		sum := sha256.Sum256([]byte(strings.ToLower(x.ID)))
		return "codex-" + hex.EncodeToString(sum[:4])
	}
	return "claude-" + x.ID[:8]
}

// threadOf is what the list of all sessions knows of a running one.
func (m *Model) threadOf(id string) desk.Thread {
	return find(m.past.Get().Items, func(x desk.Thread) bool { return handOf(x) == id })
}

// gives tells that the service can give a chat to another session.
func (m *Model) gives() bool { return m.snap.Get().Crew != nil && !m.locked.Get() }

// crew are the sessions that run: first those that wait for the user, then the
// pinned ones, those at work and the idle ones.
func (m *Model) crew() []desk.Hand {
	out := slices.Clone(m.snap.Get().Crew)
	if out == nil && !m.narrow() { // an older service, or none
		for _, x := range m.past.Get().Items {
			if x.State != desk.Closed && x.State != desk.NoSession {
				out = append(out, desk.Hand{ID: handOf(x), Name: x.Name, Project: x.Project, State: x.State, Asks: cmp.Or(x.Asks, x.Denied)})
			}
		}
	}
	rank := func(h desk.Hand) int {
		switch {
		case h.State == desk.Waiting:
			return 0
		case m.threadOf(h.ID).Pinned:
			return 1
		case h.State == desk.Working:
			return 2
		}
		return 3
	}
	slices.SortStableFunc(out, func(a, b desk.Hand) int { return rank(a) - rank(b) })
	return out
}

func (m *Model) handNamed(id string) desk.Hand {
	return find(m.crew(), func(h desk.Hand) bool { return h.ID == id })
}

// handTitle is what a session goes by in a list of them: its name, or else
// where it runs.
func (m *Model) handTitle(h desk.Hand) string {
	if !h.Untitled {
		return h.Name
	}
	return cmp.Or(h.Project, m.T.Talks.NewHand)
}

// besideName is what tells a session without a title from the others: which AI
// it is, and since when it runs if that is not enough.
func (m *Model) besideName(h desk.Hand) string {
	if !h.Untitled {
		return ""
	}
	var alike []time.Time
	for _, x := range m.crew() {
		if x.ID != h.ID && x.Untitled && x.Agent == h.Agent && m.handTitle(x) == m.handTitle(h) {
			alike = append(alike, x.Began)
		}
	}
	ai := cmp.Or(map[string]string{"claude": "Claude", "codex": "Codex", "pi": "Pi"}[h.Agent], h.Agent)
	if len(alike) == 0 || h.Began.IsZero() {
		return ai
	}
	day := func(t time.Time) string { return t.Local().Format(time.DateOnly) }
	at, today := h.Began.Local().Format("15:04"), day(m.now.Get())
	if day(h.Began) == today {
		return dotted(ai, at)
	}
	when := m.T.Leaves.Day(h.Began.Local())
	if slices.ContainsFunc(alike, func(t time.Time) bool { return day(t) == day(h.Began) }) {
		when += " " + at
	}
	return dotted(ai, when)
}

// byOf is who answers in a chat. An older service only says whether it is a
// session.
func (m *Model) byOf(c desk.Chat) string {
	if c.By != "" || m.snap.Get().Crew != nil {
		return c.By
	}
	switch {
	case c.State == desk.Off || c.State == desk.Held || c.ID == "":
		return ""
	case !c.Followed:
		return desk.OnCall
	}
	return find(m.crew(), func(h desk.Hand) bool { return h.Name == c.SessionName }).ID
}

// calls is what a chat's host is called.
func (m *Model) calls(id string, c desk.Chat) string {
	switch id {
	case "":
		if c.Followed && c.SessionName != "" {
			return c.SessionName
		}
		return m.T.Talks.Nobody
	case desk.OnCall:
		return m.T.Talks.OnCall
	case desk.NewHand:
		return m.T.Talks.NewHand
	}
	if h := m.handNamed(id); h.ID != "" {
		return h.Name
	}
	return cmp.Or(c.SessionName, id)
}

// within tells whether a chat belongs in the list of a spot.
func (m *Model) within(spot string, c desk.Chat) bool {
	switch by := m.byOf(c); spot {
	case spotAll:
		return true
	case spotNobody:
		return by == "" && c.Session != desk.Closed
	default:
		return by == spot || slices.ContainsFunc(c.Things, func(x desk.Affair) bool { return x.Session == spot })
	}
}

func (m *Model) countIn(spot string) int {
	n := 0
	for _, c := range m.snap.Get().Chats {
		if m.within(spot, c) {
			n++
		}
	}
	return n
}

// spotted is the spot that shows: a session that ended has none.
func (m *Model) spotted() string {
	at := m.spot.Get()
	if at == spotWaits {
		if x := m.snap.Get(); x.Waiting == nil && len(x.Decide) == 0 { // an older service does not know
			return spotAll
		}
		return at
	}
	if at == "" || strings.HasPrefix(at, "/") || at == desk.OnCall || m.handNamed(at).ID != "" {
		return at
	}
	return spotAll
}

// give has another session answer in a chat, or see to a matter in one.
func (m *Model) give(w carried, to string) {
	if to == w.from {
		m.stays(w, to)
		return
	}
	m.giving(desk.Action{Do: w.do, ID: w.id, App: w.app, Name: w.name, Text: to}, w, to)
}

// stays says that it is with them already, so that a press is never without an
// answer, and what keeps on-call from writing there.
func (m *Model) stays(w carried, to string) {
	ui.Untrack(func() struct{} {
		say := ui.Toast{Title: m.T.Talks.Same(w.name, m.calls(to, desk.Chat{}))}
		if to == desk.OnCall && m.snap.Get().Paused {
			say.Description, say.Action, say.OnAction = m.T.Talks.Paused, m.T.ResumeAll, m.goOn
		}
		m.say(say)
		return struct{}{}
	})
}

func (m *Model) giving(a desk.Action, w carried, to string) {
	if m.locked.Peek() {
		m.fail(desk.ErrReadOnly)
		return
	}
	go func() {
		got, err := m.svc.Give(context.Background(), a)
		m.post(func() {
			t := m.T.Talks
			switch {
			case err != nil:
				m.fail(err)
			case got.Ask != nil:
				m.agreed = false
				m.question.Set(got.Ask)
			case got.Later && to == desk.NewHand:
				m.say(ui.Toast{Title: t.Opening})
			case got.Later:
				m.say(ui.Toast{Title: t.Then})
			case got.From == to:
				m.stays(w, to)
			default:
				back := w
				back.from = to
				m.say(ui.Toast{Title: t.Gave(w.name, ui.Untrack(func() string { return m.calls(to, desk.Chat{}) })), Description: t.Told, Timeout: 8 * time.Second,
					Action: m.T.Undo, OnAction: func() { m.give(back, got.From) }})
			}
		})
	}()
}

// hear reads the last messages of the chats that show. The service answers for
// those it has, and is asked again for the rest.
func (m *Model) hear(of []desk.Chat) {
	if m.hearing != nil {
		m.hearing()
	}
	if m.narrow() || m.locked.Peek() || len(of) == 0 {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	m.hearing = cancel
	go func() {
		const atOnce, tries = 60, 6
		for try := 0; try < tries && len(of) > 0; try++ {
			if try > 0 {
				select {
				case <-ctx.Done():
					return
				case <-time.After(2 * time.Second):
				}
			}
			var left []desk.Chat
			for part := range slices.Chunk(of, atOnce) {
				got, err := m.svc.Said(ctx, part)
				if err != nil || ctx.Err() != nil {
					return
				}
				for _, c := range part {
					if !slices.ContainsFunc(got, func(x desk.LastWord) bool { return x.App == c.App && x.ID == c.ID }) {
						left = append(left, c)
					}
				}
				m.post(func() {
					m.lastWords.Update(func(was map[string]desk.LastWord) map[string]desk.LastWord {
						next := make(map[string]desk.LastWord, len(was)+len(got))
						for k, v := range was {
							next[k] = v
						}
						for _, x := range got {
							next[string(x.App)+x.ID] = x
						}
						return next
					})
				})
			}
			of = left
		}
	}()
}

// lately is the last sign of a chat.
func (m *Model) lately(c desk.Chat) time.Time {
	if x := m.lastWords.Get()[string(c.App)+c.ID].Last; x != nil && x.At.After(c.Last) {
		return x.At
	}
	return c.Last
}

// lastLine is what stands below a chat's name: what is wrong, else what was
// said last, else what kind of chat it is.
func (m *Model) lastLine(c desk.Chat) (text string, ink s.Color) {
	t, muted := m.T, s.Color(s.Palette.TextMuted)
	switch {
	case c.Giving != nil && c.Giving.State == "trouble":
		return cmp.Or(c.Giving.Why, t.Failed), amber
	case c.State == desk.Stuck && c.Reason != desk.ReasonOffline:
		return m.failed(c.Reason), amber
	case c.State == desk.Yours && c.Until.IsZero():
		return t.Yours, muted
	case c.State == desk.Yours:
		return t.YoursUntil(c.Until), muted
	}
	if text, ink := m.ended(c); text != "" {
		return text, ink
	}
	x := m.lastWords.Get()[string(c.App)+c.ID].Last
	if x == nil {
		return dotted(t.Kind(c.App, c.Scope), c.Account), muted
	}
	said := x.Text
	if said == "" {
		said = cmp.Or(t.WeCom.Kinds[x.Type], t.WeCom.Kinds["other"])
	}
	switch {
	case x.Mine:
		said = t.Talks.You + said
	case c.Scope == desk.Group && x.From != "":
		said = x.From + t.Agenda.Colon + said
	}
	return said, muted
}

// alike is the same for chats that look the same in the list.
func alike(c desk.Chat) string {
	return string(c.App) + string(c.Scope) + strings.ToLower(strings.TrimSpace(c.Name))
}

// apartBy is what tells a chat from another one of its name: the department
// and work of a person, or what a group is for, else who owns it.
func (m *Model) apartBy(c desk.Chat) string {
	if m.twins == nil || !m.twins.Get()[alike(c)] {
		return ""
	}
	if c.Scope == desk.Person {
		x := m.owner(c.Who).Side(c.Who)
		return dotted(cmp.Or(x.Of("team").Text, c.About), x.Of("title").Text)
	}
	if head := m.owner(c.Head).Name; c.About == "" && head != "" {
		return m.T.Talks.Head(head)
	}
	return c.About
}

// clock is the time of a message: of the day today, else the day.
func (m *Model) clock(at time.Time) string {
	if at.IsZero() {
		return ""
	}
	if at = at.Local(); at.Format(time.DateOnly) == m.now.Get().Local().Format(time.DateOnly) {
		return at.Format("15:04")
	}
	return m.T.Dates.Day(at)
}

// badged is the picture of whoever a chat is with, and the icon of its app.
func (m *Model) badged(c desk.Chat, size float32) {
	ui.Box().Style(s.Width(size+3), s.Height(size+3), s.NoShrink(true), s.Position(s.Relative)).Children(func() {
		m.likeness(c, size)
		small := size * 0.44
		at := s.Of(s.Position(s.Absolute), s.Right(0), s.Bottom(0), s.Width(small), s.Height(small), s.Radius(small*0.28))
		if b := m.appIcon(c.App); b != nil {
			ui.Image(b).Fit(ui.Cover).Style(at)
			return
		}
		ui.Box().Style(at, s.Background(cardColor), s.BorderWidth(1), s.BorderColor(rimInk), s.Align(s.Center), s.Justify(s.Center)).Children(func() {
			first := "?"
			for _, r := range m.appName(c.App) {
				first = string(r)
				break
			}
			ui.Text(first).Style(s.FontSize(small*0.6), s.FontWeight(s.Semibold), s.LineHeight(1), s.TextColor(gray), s.NoWrap(true))
		})
	})
}

func (m *Model) appIcon(app desk.App) *ui.Bitmap {
	b, seen := m.appIcons[app]
	if !seen {
		if r := m.root().AppIcon; r != nil {
			if img := r(string(app)); img != nil {
				b = ui.NewBitmap(img)
			}
		}
		m.appIcons[app] = b
	}
	return b
}

// dot is how a session is doing. The color is never alone: who waits is in
// bold and says so, and the others have a name for it under the pointer.
func (m *Model) dot(of func() desk.Session, over func() bool) {
	ui.Box().Style(s.Width(8), s.Height(8), s.Radius(4), s.NoShrink(true), s.BorderWidth(1.5), s.Dynamic(func() s.Attr {
		ink, full := gray, false
		switch of() {
		case desk.Waiting:
			ink, full = amber, true
		case desk.Working:
			ink, full = accent, true
		}
		if over != nil && over() {
			ink = s.RGB(255, 255, 255)
		}
		if full {
			return s.Of(s.BorderColor(ink), s.Background(ink))
		}
		return s.Of(s.BorderColor(ink), s.Background(s.Transparent))
	}))
}

func (m *Model) stateName(x desk.Session) string {
	switch x {
	case desk.Waiting:
		return m.T.Talks.Waits
	case desk.Working:
		return m.T.Talks.Working
	}
	return m.T.Talks.Idle
}

// hall is the page of chats: who answers on the left, their chats on the
// right. A chat is given to another session by dragging it there, or from the
// name beside it.
func (m *Model) hall() {
	ui.Watch(func() string { return m.wanted.Get() + map[bool]string{true: "\x00all"}[m.all.Get()] }, func(now, before string) {
		if now == before {
			m.remember(0)
		} else {
			m.remember(200 * time.Millisecond)
		}
	})
	at := ui.NewSignal(ui.Point{})
	follow := func(_ carried, p ui.Point) { at.Set(p) }
	page := ui.Row().Style(s.Grow(1), s.MinHeight(0), s.Align(s.Stretch), s.Position(s.Relative)).
		OnDrop(func(carried, ui.Point) {}).OnDragMove(follow)
	page.Children(func() {
		m.hands(follow)
		rule()
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Background(cardColor)).Children(func() {
			ui.DynamicOn(m.spotted, func(spot string) {
				switch spot {
				case spotPast:
					m.sessions()
				case spotWaits:
					m.column(m.T.Waits.Tab, nil)
					m.sheet(m.whoWaits)
				default:
					m.talksOf(spot)
				}
			})
		})
		// The chat under the pointer. The window's sidebar is left of the page.
		ui.Show(func() bool { return m.lifted.Get().id != "" && at.Get() != ui.Point{} }, func() {
			w := ui.Untrack(m.lifted.Get)
			ui.Row().Style(card, s.Position(s.Absolute), s.Left(func() float32 { return at.Get().X - sidebarWidth + 10 }), s.Top(func() float32 { return at.Get().Y + 10 }),
				s.Padding(6, 12, 6, 8), s.Gap(8), s.Align(s.Center), s.Opacity(0.92), s.MaxWidth(220), s.Shadow(s.BoxShadow{Y: 6, Blur: 18, Color: s.RGBA(15, 23, 42, 0.22)})).Children(func() {
				if c := ui.Untrack(func() desk.Chat { return m.chatOf(w.id) }); c.ID != "" {
					m.badged(c, 24)
				}
				ui.Text(w.name).Style(strong, oneLine)
			})
		})
	})
	ui.Watch(func() string { return m.lifted.Get().id }, func(id, _ string) {
		if id == "" {
			at.Set(ui.Point{})
		}
	})
}

// spotRow is a line of the left column. It takes a chat dropped on it when to
// is set.
func (m *Model) spotRow(spot, to string, lead func(over func() bool), name, beside func() string, bold func() bool, sub func() string, count func() int, follow func(carried, ui.Point), press func()) ui.Element {
	over := ui.NewSignal(false)
	white := s.RGB(255, 255, 255)
	on := func() bool { return spot != "/" && m.spotted() == spot }
	e := ui.ButtonBase().OnClick(press).Style(s.Direction(s.Horizontal), s.Width(s.Fill), s.NoShrink(true), s.Align(s.Start), s.Justify(s.Start), s.Gap(9), s.Padding(6, 9), s.Radius(7), s.Dynamic(func() s.Attr {
		switch {
		case over.Get():
			return s.Background(s.Palette.Accent)
		case on():
			return s.Background(chosenRow)
		}
		return s.Hover(s.Background(quiet))
	}))
	if to != "" {
		e.OnDrop(func(w carried, _ ui.Point) { over.Set(false); m.give(w, to) }).OnDragOver(func(w carried, in bool) { over.Set(in && (w.do != desk.GiveThing || to != desk.OnCall)) }).OnDragMove(follow)
	}
	e.Children(func() {
		ui.Row().Style(s.Width(14), s.Height(19), s.NoShrink(true), s.Align(s.Center), s.Justify(s.Center)).Children(func() { lead(over.Get) })
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			called := func(more ...s.Attr) {
				ui.Text(name).Style(s.FontSize(13), s.LineHeight(1.5), oneLine, s.Dynamic(func() s.Attr {
					weight := s.FontWeight(s.Regular)
					if bold != nil && bold() {
						weight = s.FontWeight(s.Semibold)
					}
					if over.Get() {
						return s.Of(weight, s.TextColor(white))
					}
					return weight
				}), s.Of(more...))
			}
			if beside == nil {
				called()
			} else {
				// Below the name where there is no room beside it.
				ui.Row().Style(s.Wrap(true), s.Align(s.Center), s.MinWidth(0)).Children(func() {
					called(s.Margin(0, 6, 0, 0))
					ui.Show(func() bool { return beside() != "" }, func() {
						ui.Text(beside).Style(small, s.MaxLines(2), s.TextColor(func() s.Color {
							if over.Get() {
								return white
							}
							return gray
						}))
					})
				})
			}
			if sub != nil {
				ui.Show(func() bool { return sub() != "" }, func() {
					ui.Text(sub).Style(small, s.MaxLines(2), s.TextColor(func() s.Color {
						if over.Get() {
							return white
						}
						return amber
					}))
				})
			}
		})
		if count != nil {
			ui.Text(func() string { return itoa(count()) }).Style(small, digits, s.LineHeight(1.6), s.NoShrink(true), s.TextColor(func() s.Color {
				if over.Get() {
					return white
				}
				return gray
			}))
		}
	})
	return e
}

// hands is the left column: the sessions, and who else answers.
func (m *Model) hands(follow func(carried, ui.Point)) {
	t := m.T.Talks
	picture := func(icon *ui.SVG) func(func() bool) {
		return func(over func() bool) {
			ui.Icon(icon).Style(s.Width(14), s.Height(14), s.TextColor(func() s.Color {
				if over() {
					return s.RGB(255, 255, 255)
				}
				return gray
			}))
		}
	}
	plainRow := func(spot, to string, icon *ui.SVG, name string, count func() int) {
		m.spotRow(spot, to, picture(icon), func() string { return name }, nil, nil, nil, count, follow, func() { m.spot.Set(spot) })
	}
	idle := func(h desk.Hand) bool {
		return h.State != desk.Waiting && h.State != desk.Working && m.countIn(h.ID) == 0 && !m.threadOf(h.ID).Pinned
	}
	part := func(folded bool) func() []desk.Hand {
		return func() []desk.Hand {
			return slices.DeleteFunc(m.crew(), func(h desk.Hand) bool { return idle(h) != folded })
		}
	}
	row := func(h desk.Hand) {
		now := func() desk.Hand { return m.handNamed(h.ID) }
		waits := func() bool { return now().State == desk.Waiting }
		m.spotRow(h.ID, h.ID, func(over func() bool) { m.dot(func() desk.Session { return now().State }, over) }, func() string { return m.handTitle(now()) }, func() string { return m.besideName(now()) }, waits, func() string {
			if !waits() {
				return ""
			}
			if x := now().Asks; x != "" {
				return t.Asks(x)
			}
			return t.Waits
		}, func() int { return m.countIn(h.ID) }, follow, func() { m.spot.Set(h.ID) }).
			Tooltip(func() string { return dotted(m.stateName(now().State), now().Project) }).ContextMenu(func(menu *ui.Menu) { m.handMenu(menu, h) })
	}
	of := func(h desk.Hand) string { return h.ID }
	open := m.unfolded
	ui.Column().Style(s.Width(190), s.NoShrink(true), s.Background(pageColor)).Children(func() {
		ui.Row().DragWindow().Style(s.Height(barHeight), s.NoShrink(true), s.Align(s.Center), s.Padding(0, 10, 0, 18)).Children(func() {
			ui.Text(m.T.Chats).Style(heading, oneLine, s.Grow(1))
			if !m.narrow() {
				iconButton(icons.Search, t.FindOld, func() { m.spot.Set(spotPast) })
			}
		})
		ui.ScrollView().TrackScroll(m.scrolled("hands")).Style(s.Grow(1), s.MinHeight(0)).Children(func() {
			ui.Column().Style(s.Padding(2, 8, 20, 8), s.Gap(1)).Children(func() {
				plainRow(spotAll, "", icons.MessagesSquare, t.All, func() int { return len(m.snap.Get().Chats) })
				waits := func() int { x := m.snap.Get(); return len(x.Decide) + len(waitsOf(x.Waiting, false)) }
				ui.Show(func() bool { return waits() > 0 || m.spotted() == spotWaits }, func() {
					plainRow(spotWaits, "", icons.Inbox, m.T.Waits.Tab, waits)
				})
				ui.Box().Style(s.Height(6))
				ui.For(part(false), of, row)
				ui.Show(func() bool { return len(part(true)()) > 0 }, func() {
					shown := func() bool { return open.Get() || m.lifted.Get().id != "" }
					m.spotRow("/", "", func(func() bool) {
						ui.DynamicOn(shown, func(on bool) {
							icon := icons.ChevronRight
							if on {
								icon = icons.ChevronDown
							}
							ui.Icon(icon).Style(s.Width(14), s.Height(14), s.TextColor(gray))
						})
					}, func() string { return t.Folded }, nil, nil, nil, func() int { return len(part(true)()) }, follow, func() { open.Update(func(on bool) bool { return !on }) })
					ui.Show(shown, func() {
						ui.Column().Style(s.Padding(0, 0, 0, 14), s.Gap(1)).Children(func() { ui.For(part(true), of, row) })
					})
				})
				ui.Show(func() bool { return m.phase.Get() == ready }, func() {
					parting()
					plainRow(desk.OnCall, desk.OnCall, icons.Bot, t.OnCall, func() int { return m.countIn(desk.OnCall) })
					plainRow(spotNobody, "", icons.CircleSlash, t.Nobody, func() int { return m.countIn(spotNobody) })
					ui.Show(m.gives, func() {
						m.spotRow("/", desk.NewHand, picture(icons.Plus), func() string { return t.NewHand }, nil, nil, nil, nil, follow, func() { m.say(ui.Toast{Title: t.NewHow}) })
					})
				})
			})
		})
	})
}

// handMenu is what can be done with a session.
func (m *Model) handMenu(menu *ui.Menu, h desk.Hand) {
	t, x := m.T, ui.Untrack(func() desk.Thread { return m.threadOf(h.ID) })
	if m.narrow() {
		return
	}
	id := cmp.Or(x.ID, h.ID)
	do := func(v desk.Verb) func() { return func() { m.Do(desk.Action{Do: v, ID: id, Name: h.Name}) } }
	if m.sessionOpens() {
		menu.Item(t.OpenSession).OnClick(do(desk.Open))
	}
	if x.ID == "" {
		return
	}
	if x.Pinned {
		menu.Item(t.Pin).Checked(true).OnClick(do(desk.Unpin))
	} else {
		menu.Item(t.Pin).OnClick(do(desk.Pin))
	}
	if x.Command != "" {
		menu.Item(t.Talks.Copy).OnClick(func() { m.copy(x.Command) })
	}
	if !m.locked.Peek() {
		menu.Separator()
		menu.Item(t.CloseSession).Danger().OnClick(do(desk.Close))
	}
}

// talksOf is the right side: the chats of a spot.
func (m *Model) talksOf(spot string) {
	t := m.T.Talks
	query, scope := stays(m, "find", ui.NewSignal("")), m.talkScope
	title := func() string {
		switch spot {
		case spotAll:
			return t.All
		case spotNobody:
			return t.Nobody
		}
		if h := m.handNamed(spot); h.Untitled { // as in the list
			return m.handTitle(h)
		}
		return m.calls(spot, desk.Chat{})
	}
	ui.Row().DragWindow().Style(s.Height(barHeight), s.NoShrink(true), s.Align(s.Center), s.Gap(6), besideButtons(22, 18, func() float32 { return 0 })).Children(func() {
		m.backButton(nil)
		ui.Text(title).Style(heading, oneLine, s.Grow(1), s.MinWidth(0))
		iconButton(icons.SlidersHorizontal, t.Filter, nil).Menu(func(menu *ui.Menu) {
			for i, x := range []string{m.T.AllTab, m.T.PersonTab, m.T.GroupTab} {
				menu.Item(x).Checked(scope.Peek() == i).OnClick(func() { scope.Set(i) })
			}
		}).Style(s.TextColor(func() s.Color {
			if scope.Get() != 0 {
				return accent
			}
			return s.Palette.TextMuted
		}))
		ui.SearchField(query).Placeholder(t.Find).Label(m.T.SearchChats).Style(s.Height(30), s.Width(180), s.NoShrink(true))
	})
	ui.ScrollView().TrackScroll(m.scrolled("page")).Style(s.Grow(1), s.MinHeight(0)).Children(func() {
		ui.Column().Style(s.Padding(2, 12, 40, 12), s.Gap(16)).Children(func() {
			if spot != spotAll && spot != spotNobody && spot != desk.OnCall {
				m.aboutHand(spot)
			}
			m.finder(query, scope.Get, func(c desk.Chat) bool { return m.within(spot, c) }, func() bool {
				return spot == spotAll || spot == spotNobody || strings.TrimSpace(query.Get()) != ""
			}, false, m.talkRow)
		})
	})
}

// aboutHand is what a session does, and what it needs from the user.
func (m *Model) aboutHand(id string) {
	t := m.T.Talks
	now := func() desk.Hand { return m.handNamed(id) }
	open := func() { m.Do(desk.Action{Do: desk.Open, ID: cmp.Or(m.threadOf(id).ID, id), Name: now().Name}) }
	ui.Column().Style(s.Gap(10), s.Padding(0, 10), s.NoShrink(true)).Children(func() {
		ui.Row().Style(s.Gap(10), s.Align(s.Center)).Children(func() {
			ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
				doing := func() string { return find(m.web().Web.Sessions, func(w desk.Worker) bool { return w.ID == id }).Doing }
				ui.Show(func() bool { return doing() != "" }, func() { ui.Text(doing).Style(small, s.MaxLines(2)) })
				ui.Text(func() string {
					x := m.threadOf(id)
					parts := []string{m.stateName(now().State), now().Project}
					if x.Background {
						parts = append(parts, m.T.InBackground)
					}
					if x.In != "" && x.In != "Rex" {
						parts = append(parts, m.T.In(x.In))
					}
					if x.Agent == "codex" {
						parts = append(parts, "Codex")
					}
					if x.Missing {
						parts = append(parts, m.T.DirGone)
					} else if x.Dir != "" {
						parts = append(parts, tilde(x.Dir))
					}
					return dotted(parts...)
				}).Style(small, oneLine)
			})
			if m.sessionOpens() {
				ui.Show(func() bool { return now().State != desk.Waiting }, func() { button(m.T.OpenSession, icons.ExternalLink, plain, open) })
			}
			ui.Show(func() bool { return m.sessionOpens() }, func() {
				iconButton(icons.Ellipsis, m.T.More+" "+m.handTitle(ui.Untrack(now)), nil).Menu(func(menu *ui.Menu) { m.handMenu(menu, ui.Untrack(now)) })
			})
		})
		ui.Show(func() bool { return now().State == desk.Waiting }, func() {
			ui.Row().Style(s.Gap(10), s.Padding(9, 10, 9, 14), s.Radius(10), s.Background(amberTint), s.Align(s.Center)).Children(func() {
				ui.Icon(icons.Help).Style(s.Width(16), s.Height(16), s.TextColor(amber), s.NoShrink(true))
				ui.Text(func() string {
					if x := now().Asks; x != "" {
						return t.Need + x
					}
					return t.Waits
				}).Style(strong, s.Grow(1), s.MinWidth(0), s.MaxLines(4))
				if m.sessionOpens() {
					button(m.T.OpenSession, icons.ExternalLink, plain, open)
				}
			})
		})
	})
}

// talkRow is a chat on this Mac's page.
func (m *Model) talkRow(c desk.Chat) {
	t := m.T
	now := func() desk.Chat {
		if x := m.chatOf(c.ID); x.ID != "" {
			return x
		}
		return c
	}
	load := func() carried {
		x := now()
		return carried{do: desk.GiveChat, id: c.ID, name: c.Name, app: c.App, from: m.byOf(x)}
	}
	over := ui.NewSignal(false)
	menu := func(menu *ui.Menu) { m.chatMenu(menu, ui.Untrack(now)) }
	split := func() bool { return len(m.apart(now())) > 0 }
	e := ui.Column().Style(s.Padding(7, 10), s.Radius(9), s.Gap(2), s.NoShrink(true), s.Hover(s.Background(quiet)), s.Dynamic(func() s.Attr {
		if m.lifted.Get().id == c.ID {
			return s.Opacity(0.35)
		}
		return s.Opacity(1)
	})).ContextMenu(menu).OnHover(func(in bool) { over.Set(in) })
	if !m.narrow() {
		// One press shows how the last message was dealt with, two open the chat.
		// The second takes back what the first did. With another Mac there may be
		// only the first.
		opens := func() bool { return ui.Untrack(now).Ending != nil }
		e.OnClick(func() {
			switch {
			case !opens() && !m.chatOpens(c.App):
			case !opens():
				m.about(c, desk.OpenChat)()
			case m.unrolled.Peek() == chatKey(c):
				m.unrolled.Set("")
			default:
				m.unrolled.Set(chatKey(c))
			}
		}).OnPointer(func(ev ui.PointerEvent) {
			if ev.Kind == ui.PointerPress && ev.Button == 0 && ev.Clicks == 2 && opens() && m.chatOpens(c.App) {
				m.about(c, desk.OpenChat)()
			}
		})
	}
	e.DragFrom(func() any {
		if ui.Untrack(func() bool { return !m.gives() || now().Fixed }) {
			return nil
		}
		return ui.Untrack(load)
	}).DragLook(s.Opacity(0)).OnDragging(func(on bool) {
		if on {
			m.lifted.Set(ui.Untrack(load))
		} else {
			m.lifted.Set(carried{})
		}
	})
	e.Children(func() {
		ui.Row().Style(s.Gap(10), s.Align(s.Center)).Children(func() {
			m.badged(c, 34)
			ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
				ui.Row().Style(s.Gap(6), s.Align(s.Center)).Children(func() {
					ui.Text(c.Name).Style(strong, oneLine)
					if c.Match != "" {
						ui.Text(c.Match).Style(small, oneLine)
					}
					m.pills(c.Who, now)
					ui.Spacer()
					ui.Show(func() bool { x := now().Share; return x != nil && x.AI > 0 }, func() {
						ui.Text(func() string { return m.shareOf(now()) }).Style(small, oneLine)
					})
					ui.Text(func() string { return m.clock(m.lately(now())) }).Style(small, digits, s.NoShrink(true))
				})
				ui.Row().Style(s.Gap(8), s.Align(s.Center), s.MinHeight(24)).Children(func() {
					ui.Text(func() string { x, _ := m.lastLine(now()); return dotted(m.apartBy(now()), x) }).Style(small, oneLine, s.Grow(1), s.Basis(0), s.MinWidth(60), s.TextColor(func() s.Color { _, ink := m.lastLine(now()); return ink }))
					shown := s.Dynamic(func() s.Attr {
						if over.Get() {
							return s.Opacity(1)
						}
						return s.Opacity(0)
					})
					if m.chatOpens(c.App) {
						iconButton(icons.ExternalLink, t.OpenChat[c.App]+" "+c.Name, m.about(c, desk.OpenChat)).Style(s.Height(24), shown)
					}
					iconButton(icons.Ellipsis, t.More+" "+c.Name, nil).Menu(menu).Style(s.Height(24), shown)
					m.answerAgain(c, now)
					ui.Show(func() bool { return !split() }, func() {
						m.who(load, now, func() *desk.Giving { return now().Giving })
					})
				})
			})
		})
		m.muchSaid(c, now, 44)
		ui.Show(func() bool { return m.unrolled.Get() == chatKey(c) }, func() { m.traced(c, now) })
		ui.Show(split, func() {
			ui.Column().Style(s.Padding(2, 0, 2, 47), s.Gap(1)).Children(func() {
				ui.For(func() []desk.Affair { return m.apart(now()) }, func(x desk.Affair) string { return x.ID + x.Title + x.Waits + x.Asked }, func(x desk.Affair) { m.affair(c, x, now) })
				ui.Row().Style(s.Gap(8), s.Align(s.Center), s.MinHeight(26)).Children(func() {
					ui.Text(t.Talks.Other).Style(small, oneLine, s.Grow(1), s.TextColor(s.Palette.Text))
					m.who(load, now, func() *desk.Giving { return now().Giving })
				})
			})
		})
	})
}

// apart are the matters of a chat that others than its host see to.
func (m *Model) apart(c desk.Chat) []desk.Affair {
	by := m.byOf(c)
	if !slices.ContainsFunc(c.Things, func(x desk.Affair) bool { return x.Session != by || x.Giving != nil }) {
		return nil
	}
	return c.Things
}

// affair is one matter in a chat.
func (m *Model) affair(c desk.Chat, x desk.Affair, chat func() desk.Chat) {
	t := m.T.Talks
	now := func() desk.Affair {
		if y := find(chat().Things, func(y desk.Affair) bool { return y.ID == x.ID }); y.ID != "" {
			return y
		}
		return x
	}
	if m.narrow() { // words that were typed on that Mac stay there
		x.Title = ""
	}
	title := cmp.Or(x.Title, t.Matter(1+slices.IndexFunc(ui.Untrack(chat).Things, func(y desk.Affair) bool { return y.ID == x.ID })))
	load := func() carried {
		return carried{do: desk.GiveThing, id: x.ID, name: title, app: c.App, from: now().Session}
	}
	e := ui.Row().Style(s.Gap(8), s.Align(s.Center), s.MinHeight(26))
	e.DragFrom(func() any {
		if ui.Untrack(func() bool { return !m.gives() }) {
			return nil
		}
		return ui.Untrack(load)
	}).DragLook(s.Opacity(0)).OnDragging(func(on bool) {
		if on {
			m.lifted.Set(ui.Untrack(load))
		} else {
			m.lifted.Set(carried{})
		}
	})
	e.Children(func() {
		ui.Text(title).Style(small, oneLine, s.TextColor(s.Palette.Text))
		ui.Text(func() string {
			y := now()
			if g := y.Giving; g != nil && g.State == "trouble" {
				return cmp.Or(g.Why, m.T.Failed)
			}
			switch y.Waits {
			case "them":
				if m.narrow() {
					return t.TheyOwe(c.Name)
				}
				return cmp.Or(y.Asked, t.TheyOwe(c.Name))
			case "us":
				return t.WeOwe
			}
			return ""
		}).Style(small, oneLine, s.Grow(1), s.Basis(0), s.MinWidth(40))
		m.who(load, func() desk.Chat { return desk.Chat{ID: c.ID, Name: title, By: now().Session, State: desk.Covered} }, func() *desk.Giving { return now().Giving })
	})
}

// pills are what the user chose for a chat.
func (m *Model) pills(who string, now func() desk.Chat) {
	t := m.T
	m.goneMark(who)
	ui.Show(func() bool { return now().Manner() == desk.Casual }, func() { pill(t.Tune.Casual, toneAccent) })
	ui.Show(func() bool { return now().Manner() == desk.Sparing }, func() { pill(t.Tune.Sparing, toneQuiet) })
	ui.Show(func() bool { return now().Trusted }, func() { pill(t.Trusted, toneGood) })
	ui.Show(func() bool { return now().Mark == "on" }, func() { pill(t.Net.MarkOn, toneQuiet) })
	ui.Show(func() bool { return now().Mark == "off" }, func() { pill(t.Net.MarkOff, toneQuiet) })
}

// answerAgain is the one press that has a chat answered again.
func (m *Model) answerAgain(c desk.Chat, now func() desk.Chat) {
	press := func(label string, do desk.Verb) {
		b := button(label, nil, plain, m.about(c, do)).Label(label + " " + c.Name).Disabled(m.locked)
		if !onPhone {
			b.Style(s.Height(24), s.Padding(0, 9))
		}
	}
	ui.Show(func() bool { return stopped(now()) }, func() { press(m.T.Resume, desk.Cover) })
	ui.Show(func() bool { x := now(); return x.Session == desk.Closed && !stopped(x) }, func() { press(m.T.Talks.Reopen, desk.Reopen) })
}

// who says who answers in a chat. A press lets the user choose somebody else.
func (m *Model) who(load func() carried, now func() desk.Chat, going func() *desk.Giving) {
	t := m.T.Talks
	type shown struct {
		name, sign, to string
		stays          bool
	}
	what := func() shown {
		c := now()
		by := m.byOf(c)
		out := shown{name: m.calls(by, c)}
		switch {
		case going() != nil && going().State == "after":
			return shown{name: t.After(m.calls(going().To, desk.Chat{})), sign: "after", to: going().To}
		case going() != nil && going().State == "opening":
			return shown{name: t.Opening, sign: "opening"}
		case c.Session == desk.Closed && by != desk.OnCall:
			out.name, out.sign = t.Closed(cmp.Or(c.SessionName, out.name)), "closed"
		case c.State == desk.Held || c.State == desk.Yours:
			out.sign = "paused"
			if by == "" {
				out.name = t.Paused
			} else {
				out.name = t.Paused + " · " + out.name
			}
		case by == "":
			out.sign = "nobody"
		case c.Review:
			out.name, out.sign = t.Careful+" · "+out.name, "careful"
		}
		return out
	}
	of := func() shown {
		x := what()
		x.stays = x.sign == "opening" || x.sign == "after" || !m.gives() || now().Fixed
		return x
	}
	ui.DynamicOn(of, func(x shown) {
		w := ui.Untrack(load)
		icon, ink := map[string]*ui.SVG{"closed": icons.TriangleAlert, "paused": icons.Pause, "nobody": icons.CircleSlash, "careful": icons.Eye}[x.sign], s.Color(s.Palette.TextMuted)
		if x.sign == "closed" {
			ink = amber
		}
		inside := func(arrow bool) {
			if x.sign == "opening" {
				ui.Spinner().Style(s.Width(12), s.Height(12))
			}
			if icon != nil {
				ui.Icon(icon).Style(s.Width(12), s.Height(12), s.TextColor(ink), s.NoShrink(true))
			}
			ui.Text(x.name).Style(small, oneLine, s.TextColor(ink))
			if arrow {
				ui.Icon(icons.ChevronDown).Style(s.Width(12), s.Height(12), s.TextColor(ink), s.NoShrink(true))
			}
		}
		flat := s.Of(s.Direction(s.Horizontal), s.Gap(4), s.Align(s.Center), s.Padding(2, 6), s.Radius(6), s.MinWidth(0), s.MaxWidth(230))
		if x.stays {
			ui.Row().Style(flat).Children(func() { inside(false) })
			if x.sign == "after" {
				act := func(v desk.Verb) desk.Action {
					return desk.Action{Do: v, ID: w.id, App: w.app, Name: w.name, Tag: w.tag()}
				}
				button(t.Now, nil, bare, func() { m.giving(act(desk.GiveNow), w, x.to) }).Label(t.Now+" "+w.name).Style(s.Height(24), s.Padding(0, 6))
				button(m.T.Cancel, nil, bare, func() { m.Do(act(desk.GiveNot)) }).Label(m.T.Cancel+" "+w.name).Style(s.Height(24), s.Padding(0, 6))
			}
			return
		}
		open := ui.NewSignal(false)
		b := ui.ButtonBase().Label(t.Who(w.name, x.name)).OnClick(func() { open.Set(true) }).Style(flat, s.Hover(s.Background(quietOver)))
		b.Children(func() { inside(true) })
		if onPhone {
			mobile.Sheet(open, mobile.SheetOptions{}, func() { m.handList(w, now, open) })
			return
		}
		ui.Popover(b, open, func(panel ui.Element) {
			panel.Label(t.Mover).Style(s.Width(250), s.MaxHeight(380), s.Padding(8), s.Radius(12))
			m.handList(w, now, open)
		}, ui.Placement{Align: s.End})
	})
}

// handList is everybody that a chat can go to.
func (m *Model) handList(w carried, now func() desk.Chat, open *ui.Signal[bool]) {
	t, query := m.T.Talks, ui.NewSignal("")
	pick := func(to string) func() { return func() { open.Set(false); m.give(w, to) } }
	line := func(name func() string, beside string, lead func(), on bool, note func() string, press func()) {
		pad := s.Padding(6, 8)
		if onPhone {
			pad = s.Padding(12, 8)
		}
		ui.ButtonBase().OnClick(press).Style(s.Direction(s.Horizontal), s.Width(s.Fill), s.Align(s.Center), s.Justify(s.Start), s.Gap(9), pad, s.Radius(7), s.NoShrink(true), s.Hover(s.Background(quiet))).Children(func() {
			ui.Row().Style(s.Width(14), s.NoShrink(true), s.Justify(s.Center), s.Align(s.Center)).Children(lead)
			ui.Text(name).Style(normal, oneLine)
			if beside != "" {
				ui.Text(beside).Style(small, s.NoWrap(true), s.NoShrink(true))
			}
			if note != nil {
				ui.Text(note).Style(small, s.TextColor(amber), s.NoWrap(true))
			}
			ui.Spacer()
			if on {
				ui.Icon(icons.Check).Style(s.Width(14), s.Height(14), s.TextColor(accent), s.NoShrink(true))
			}
		})
	}
	sign := func(icon *ui.SVG) func() {
		return func() { ui.Icon(icon).Style(s.Width(14), s.Height(14), s.TextColor(gray)) }
	}
	ui.Column().Style(s.Gap(6), s.MinHeight(0), s.Dynamic(func() s.Attr {
		if onPhone {
			return s.Padding(4, 16, 24, 16)
		}
		return s.Attr{}
	})).Children(func() {
		if onPhone {
			ui.Text(w.name).Style(heading, oneLine, s.Padding(0, 8))
		}
		// On a phone it would bring up the keyboard, so only where there is much to look through.
		if !onPhone || len(ui.Untrack(m.crew)) > 8 {
			f := ui.SearchField(query).Placeholder(t.FindHand).Label(t.FindHand)
			if f.Style(s.Height(30), s.NoShrink(true)); !onPhone {
				f.Focus()
			}
		}
		ui.ScrollView().Style(s.MinHeight(0), s.MaxHeight(300)).Children(func() {
			ui.Column().Children(func() {
				ui.For(func() []desk.Hand {
					return slices.DeleteFunc(m.crew(), func(h desk.Hand) bool { return !matches(m.handTitle(h)+" "+h.Project+" "+m.besideName(h), query.Get()) })
				}, func(h desk.Hand) string { return h.ID + m.handTitle(h) + m.besideName(h) }, func(h desk.Hand) {
					state := func() desk.Session { return m.handNamed(h.ID).State }
					line(func() string { return m.handTitle(h) }, m.besideName(h), func() { m.dot(state, nil) }, h.ID == w.from, func() string {
						if state() == desk.Waiting {
							return t.Waits
						}
						return ""
					}, pick(h.ID))
				})
			})
		})
		line2 := func() { ui.Box().Style(s.Height(1), s.Margin(2, 6), s.Background(hairline), s.NoShrink(true)) }
		line2()
		ui.Column().Style(s.NoShrink(true)).Children(func() {
			if w.do == desk.GiveChat {
				line(func() string { return t.OnCall }, "", sign(icons.Bot), w.from == desk.OnCall, nil, pick(desk.OnCall))
			}
			line(func() string { return t.NewHand }, "", sign(icons.Plus), false, nil, pick(desk.NewHand))
			if onPhone && w.do == desk.GiveChat {
				// What is chosen there shows in the list below, or asks something.
				seen := false
				ui.Watch(func() [6]bool {
					c := now()
					return [6]bool{answered(c), c.State == desk.Held, c.Trusted, c.Review, m.tuning.Get() != nil, m.question.Get() != nil}
				}, func([6]bool, [6]bool) {
					if seen {
						open.Set(false)
					}
					seen = true
				})
				button(t.Rest, icons.Ellipsis, bare, nil).Label(m.T.More+" "+w.name).Style(s.AlignSelf(s.Start), s.Height(44), s.Padding(0, 7)).
					Menu(func(menu *ui.Menu) { m.chatMenu(menu, ui.Untrack(now)) })
			}
		})
	})
}
