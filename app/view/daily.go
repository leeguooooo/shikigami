package view

import (
	"cmp"
	"context"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/words"
)

// Kept is where a phone puts the reports that it looked at.
type Kept interface {
	Load(day string) (desk.Daily, bool) // empty for the last one
	Save(desk.Daily)
	Clear()
}

// dayView is a report and how it came.
type dayView struct {
	desk.Daily
	Of     subject
	Recent bool // the seven days up to now, not a week of the calendar
	Read   bool // one is there
	Failed bool // none could be read
	Old    bool // it is the phone's own
	Gone   bool // the phone has none of that day
}

// subject is what a report is only about: a project, a person or a group.
// Empty for the whole day.
type subject struct{ Kind, Key, Name string }

func sameDay(a, b dayView) bool { return reflect.DeepEqual(a, b) }

// Day has the daily report show that day when its page opens, or now.
func (m *Model) Day(day string) {
	was := m.day.Peek()
	m.day.Set(dayView{Daily: desk.Daily{Day: day, Today: was.Today, First: was.First, Days: was.Days}})
	m.readDay(day)
}

// dayOf leads to the report that is only about one, of the last day with
// something where it does not say which.
func (m *Model) dayOf(of subject, day string) {
	m.jump(func() {
		if m.page.Peek() != pageDaily {
			m.leadTo(pageDaily)
		}
		m.dayAbout(of, day)
	})
}

func (m *Model) dayAbout(of subject, day string) {
	m.day.Set(dayView{Of: of})
	m.readDay(day)
}

func (m *Model) fromKept(kept Kept, day string) {
	if got, ok := kept.Load(day); ok {
		m.day.Set(dayView{Daily: got, Read: true, Old: true})
		return
	}
	was := m.day.Peek()
	if !was.Read {
		var ok bool
		if was.Daily, ok = kept.Load(""); !ok {
			m.day.Set(dayView{Failed: true})
			return
		}
	}
	m.day.Set(dayView{Daily: desk.Daily{Day: day, Today: was.Today, First: was.First, Days: was.Days}, Read: true, Old: true, Gone: true})
}

// readDay gets the report of a day, empty for the last one.
func (m *Model) readDay(day string) { m.lookAt(day, "") }

// readWeek gets seven days in one: from that one on, or up to now.
func (m *Model) readWeek(from string) { m.lookAt(from, "week") }

// again reads anew what shows.
func (m *Model) again() {
	switch x := m.day.Peek(); {
	case x.Recent:
		m.readWeek("")
	case x.Span != "":
		m.readWeek(x.From)
	default:
		m.readDay(x.Day)
	}
}

func (m *Model) lookAt(day, span string) {
	if m.dayLook != nil {
		m.dayLook()
	}
	ctx, cancel := context.WithCancel(context.Background())
	m.dayLook = cancel
	of, kept := m.day.Peek().Of, m.Kept
	if m.Demo || of.Key != "" || span != "" {
		kept = nil
	}
	if kept != nil && m.phase.Peek() == failed {
		m.fromKept(kept, day)
		return
	}
	go func() {
		got, err := m.svc.Daily(ctx, desk.DailyAsk{Day: day, Span: span, Kind: of.Kind, Key: of.Key})
		if err == nil && (got.Kind != of.Kind || got.Span != span) { // from a shikigami that cannot tell them apart
			err = desk.ErrGone
		}
		m.post(func() {
			switch {
			case ctx.Err() != nil:
			case err == nil:
				if kept != nil {
					kept.Save(got)
				}
				m.day.Set(dayView{Daily: got, Of: of, Read: true, Recent: span != "" && day == ""})
			case kept != nil:
				m.fromKept(kept, day)
			case !m.day.Peek().Read:
				m.day.Set(dayView{Of: of, Failed: true})
			case span != "" && m.day.Peek().Span == "":
				m.say(ui.Toast{Title: m.T.Daily.Failed})
			}
		})
	}()
}

func dateOf(day string) time.Time {
	t, _ := time.ParseInLocation(time.DateOnly, day, time.Local)
	return t
}

// daily is what was done for the user: today until now, and every day before.
func (m *Model) daily() {
	m.reread()
	if x := m.day.Peek(); x.Span == "" && x.Day == x.Today && x.Day != time.Now().Add(-4*time.Hour).Format(time.DateOnly) {
		m.readDay("") // it was today when it was looked at
	} else {
		m.again()
	}
	ui.Watch(m.phase.Get, func(phase, phase) { m.again() })
	ui.DynamicOn(m.yearOn.Get, func(year int) {
		if year != 0 {
			m.review(year)
			return
		}
		m.days()
	})
}

func (m *Model) days() {
	t := m.T.Daily
	ui.DynamicOn(func() bool { return m.day.Get().Of.Key != "" }, func(one bool) {
		var up func()
		if one {
			up = func() { m.dayAbout(subject{}, m.day.Peek().Day) }
		}
		m.below(t.Title, up, nil)
	})
	m.sheet(func() {
		ui.DynamicOn(func() subject { return m.day.Get().Of }, func(of subject) {
			if of.Key == "" {
				m.problemLine()
				return
			}
			ui.Row().Style(s.Gap(12), s.Align(s.Center), s.NoShrink(true)).Children(func() {
				m.pictured(of, 40)
				ui.Text(of.Name).Style(s.FontSize(18), s.FontWeight(s.Semibold), oneLine, s.Grow(1), s.MinWidth(0))
			})
		})
		ui.DynamicOn(func() int {
			switch x := m.day.Get(); {
			case x.Failed:
				return 1
			case !x.Read:
				return 2
			}
			return 0
		}, func(k int) {
			switch k {
			case 1:
				nothing(icons.BookOpen, t.Failed, "", func() {
					button(m.T.Net.TryAgain, icons.RefreshCw, plain, func() { m.readDay("") })
				})
			case 2:
				ui.Row().Label(m.T.Loading).Style(s.Justify(s.Center), s.Padding(80, 0)).Children(func() { ui.Spinner().Style(s.Width(20), s.Height(20)) })
			default:
				ui.DynamicOn(func() string { return fmt.Sprint(m.day.Get()) }, func(string) { m.report(ui.Untrack(m.day.Get)) })
			}
		})
	})
}

func isDone(k desk.Handled) bool  { return k.State == "done" }
func waitsMe(k desk.Handled) bool { return !isDone(k) && k.Waits == "me" }

func only(all []desk.Handled, is func(desk.Handled) bool) []desk.Handled {
	return slices.DeleteFunc(slices.Clone(all), func(k desk.Handled) bool { return !is(k) })
}

// onYou is what the user has to do something about, whatever it belongs to.
func (m *Model) onYou(all []desk.Handled, x dayView) {
	if len(all) == 0 {
		return
	}
	section(m.T.Daily.Mine, func() {
		for i, k := range all {
			if i > 0 {
				line()
			}
			ui.Row().Style(row).Children(func() {
				glyph(icons.Hand, toneAccent, 32)
				ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
					ui.Text(m.sentence(k)).Style(normal)
					ui.Text(dotted(cmp.Or(x.Names[k.Project], k.Project), cmp.Or(k.Name, k.SessionName), m.whenOf(k.From, x))).Style(small)
				})
				if label := m.T.OpenChat[k.App]; m.sessionOpens() && k.Session != "" {
					button(m.T.OpenSession, nil, primary, func() { m.Do(desk.Action{Do: desk.Open, ID: k.Session, Name: k.SessionName}) })
				} else if m.chatOpens(k.App) && label != "" && k.Chat != "" {
					button(label, nil, primary, func() { m.Do(desk.Action{Do: desk.OpenChat, ID: k.Chat, App: k.App, Name: k.Name}) })
				}
				m.finish(k.State, k.Fate, k.Title)
			})
		}
	})
}

// whenOf is the time, and the day where it was another.
func (m *Model) whenOf(at time.Time, x dayView) string {
	if at = at.Local(); at.Add(-4*time.Hour).Format(time.DateOnly) != x.Day {
		return words.DateOf(m.T.Locale, at)
	}
	return words.Clock(at)
}

// pictured is the picture of a project, a person or a group.
func (m *Model) pictured(of subject, size float32) {
	switch {
	case of.Key == "":
		glyph(icons.Ellipsis, toneQuiet, size)
	case of.Kind == "person":
		m.portrait(of.Key, of.Name, false, size)
	case of.Kind == "group":
		m.portrait("chat:"+of.Key, of.Name, true, size)
	default:
		face(of.Name, true, size)
	}
}

// fold is a line that shows more once it is pressed. Tail comes before the
// count, which is under the line on a phone.
func (m *Model) fold(id, title string, picture func(), sub func() string, tail func(), count string, body func()) {
	open := func() bool { return m.dayOpen.Get()[id] }
	ui.ButtonBase().Label(title).Expanded(open).OnClick(func() { m.unfold(id) }).Style(row, s.Hover(s.Background(quiet))).Children(func() {
		picture()
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(title).Style(strong, oneLine)
			ui.Text(sub).Style(small, oneLine)
			if onPhone && count != "" {
				ui.Text(count).Style(small, oneLine)
			}
		})
		if tail != nil {
			tail()
		}
		if !onPhone && count != "" {
			ui.Text(count).Style(small, s.NoWrap(true), s.NoShrink(true), digits)
		}
		ui.DynamicOn(open, func(on bool) {
			icon := icons.ChevronRight
			if on {
				icon = icons.ChevronDown
			}
			ui.Icon(icon).Style(s.Width(14), s.Height(14), s.NoShrink(true), s.TextColor(s.Palette.TextMuted))
		})
	})
	ui.Show(open, func() {
		side := float32(60)
		if onPhone {
			side = 16
		}
		ui.Column().Style(s.Padding(0, 16, 12, side)).Children(body)
	})
}

// also is what the user decided, what sessions did without asking, and
// private life: a line for each.
func (m *Model) also(x dayView) {
	t := m.T.Daily
	life, minor := only(x.Matters, func(k desk.Handled) bool { return k.Life }), only(x.Matters, func(k desk.Handled) bool { return k.Minor && !k.Life })
	open := only(openOf(x), func(k desk.Handled) bool { return !isDone(k) && !waitsMe(k) })
	if x.Of.Key != "" { // there it is among the rest
		life = nil
	}
	if len(x.Decided)+len(x.Lapsed)+len(x.Steps)+len(life)+len(minor)+len(open) == 0 {
		return
	}
	section(t.Besides, func() {
		first := true
		put := func(title string, icon *ui.SVG, look tone, sub string, n int, body func()) {
			if n == 0 {
				return
			}
			if !first {
				line()
			}
			first = false
			m.fold("besides "+title, title, func() { glyph(icon, look, 32) }, func() string { return sub }, nil, t.N(n), body)
		}
		list := func(of []desk.Handled) func() {
			return func() {
				for i, k := range of {
					m.entry(i+1, k, x)
				}
			}
		}
		put(t.Smaller, icons.Ellipsis, toneQuiet, t.SmallerSub, len(minor), list(minor))
		put(t.Open, icons.Hourglass, toneWait, t.OpenSub, len(open), list(open))
		var sub string
		if len(x.Decided) > 0 {
			sub = x.Decided[0].Text
		}
		put(t.Decided, icons.Check, toneGood, sub, len(x.Decided), func() {
			for _, k := range x.Decided {
				m.decided(k)
			}
		})
		put(t.Lapsed, icons.Hourglass, toneQuiet, t.LapsedSub, len(x.Lapsed), func() {
			for _, k := range x.Lapsed {
				ui.Column().Style(s.Gap(2), s.Padding(6, 0)).Children(func() {
					ui.Text(k.Text).Style(normal).Selectable()
					ui.Text(dotted(words.Clock(k.At.Local()), cmp.Or(k.Name, t.Unnamed))).Style(small)
				})
			}
		})
		put(t.Steps, icons.SquareTerminal, toneAccent, t.StepsSub, len(x.Steps), func() {
			for _, k := range x.Steps {
				ui.Column().Style(s.Gap(2), s.Padding(6, 0)).Children(func() {
					ui.Text(k.Text).Style(normal).Selectable()
					ui.Text(dotted(words.Clock(k.At.Local()), cmp.Or(k.Name, t.Unnamed))).Style(small)
					if k.Under != "" {
						ui.Text(m.T.Same.Under(k.Under)).Style(small)
					}
					ui.Text(m.T.Away.Undo + ": " + k.Undo).Style(small).Selectable()
				})
			}
		})
		put(t.Life, icons.House, toneQuiet, t.LifeSub, len(life), list(life))
	})
}

var heat = []s.Color{
	s.LightDark(s.RGBA(49, 87, 213, 0.10), s.RGBA(142, 166, 255, 0.14)),
	s.LightDark(s.RGBA(49, 87, 213, 0.22), s.RGBA(142, 166, 255, 0.28)),
	s.LightDark(s.RGBA(49, 87, 213, 0.40), s.RGBA(142, 166, 255, 0.48)),
}

// cell is a day in the calendar: darker with more matters, full when it is the
// one that shows. Today has a ring, on a phone its name instead of the weekday.
func (m *Model) cell(x dayView, at time.Time, weekday string) {
	t := m.T.Daily
	day := at.Format(time.DateOnly)
	n, known := x.Days[day]
	on, today := day == x.Day, day == x.Today
	about := words.DayOf(m.T.Locale, at)
	if n > 0 {
		about += " · " + t.N(n)
	}
	high, round := float32(26), float32(7)
	if weekday != "" {
		high, round = 52, 12
	}
	b := ui.ButtonBase().Label(about).Tooltip(about).Disabled(!known && !today).OnClick(func() { m.readDay(day) }).
		Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Height(high), s.Radius(round), s.Direction(s.Vertical), s.Align(s.Center), s.Justify(s.Center), s.BorderWidth(1.5), s.BorderColor(s.Transparent), s.TextColor(s.Palette.Text))
	switch {
	case on:
		b.Style(s.Background(s.Hex("#3157d5")), s.TextColor(s.RGB(255, 255, 255)), s.FontWeight(s.Semibold))
	case known:
		b.Style(s.Background(heat[min(max(n-1, 0)/3, 2)]), s.Hover(s.BorderColor(hairline)))
	case !today:
		b.Style(s.Opacity(.45), s.TextColor(s.Palette.TextMuted))
	}
	if today && !on {
		b.Style(s.BorderColor(accent), s.TextColor(accent), s.FontWeight(s.Semibold))
	}
	b.Children(func() {
		if weekday == "" {
			ui.Text(itoa(at.Day())).Style(s.FontSize(11), digits)
			return
		}
		if today {
			weekday = t.Now
		}
		ui.Text(weekday).Style(s.FontSize(11), s.LineHeight(1.3), s.NoWrap(true), s.Opacity(.75))
		ui.Text(itoa(at.Day())).Style(s.FontSize(16), s.LineHeight(1.3), digits)
	})
}

// nearest is the last day up to at that has something, or else the first one.
func nearest(x dayView, at time.Time) string {
	want, best, first := at.Format(time.DateOnly), "", x.Today
	for d := range x.Days {
		if d <= want && d > best {
			best = d
		}
		first = min(first, d)
	}
	if best == "" {
		return first
	}
	return best
}

func (m *Model) unfold(id string) {
	m.dayOpen.Update(func(was map[string]bool) map[string]bool {
		next := map[string]bool{id: !was[id]}
		for key, v := range was {
			if key != id {
				next[key] = v
			}
		}
		return next
	})
}

func (m *Model) origin(k desk.Handled) {
	t := m.T.Daily
	where := ""
	if k.App != "" {
		where = m.T.Net.Apps[string(k.App)]
	}
	when := words.Clock(k.From)
	if to := words.Clock(k.To); to != when {
		when = t.Between(when, to)
	}
	about := []string{dotted(where, cmp.Or(k.Where, k.Name), strings.Join(k.Others, " "), when)}
	if len(k.Told) > 0 { // several days in one: what each of them said
		about = nil
		for _, d := range k.Told {
			about = append(about, words.DateOf(m.T.Locale, dateOf(d.Day))+"  "+d.Text)
		}
	}
	for _, c := range k.Commits {
		about = append(about, t.Commit(c))
	}
	by := ""
	if k.SessionName != "" {
		by = t.By(k.SessionName)
	}
	sent := ""
	if k.Sent > 0 {
		sent = t.SentN(k.Sent)
	}
	if x := dotted(by, sent); x != "" {
		about = append(about, x)
	}
	switch by := t.EndedBy[k.EndedBy]; {
	case !k.Ended.IsZero() && by != nil:
		about = append(about, t.Basis(dotted(by(k.EndedFrom), k.EndedWhy)))
	case k.Quiet:
		waits := ""
		if k.Waits != "" {
			waits = t.Waits(k.Waits)
		}
		about = append(about, dotted(waits, t.LastHeard(words.DateOf(m.T.Locale, k.Last.Local()))))
	}
	ui.Row().Style(s.Margin(2, 0, 8, 0), s.Padding(10, 12), s.Gap(8), s.Radius(9), s.Background(quiet), s.Align(s.Center), s.Wrap(true)).Children(func() {
		ui.Text(strings.Join(about, "\n")).Style(small, s.LineHeight(1.65), s.Grow(1), s.Basis(180), s.MinWidth(0)).Selectable()
		if mine := k.Key != "" && !m.day.Peek().Old; mine && k.State != "done" {
			button(t.Finish, icons.Check, plain, func() { m.Do(desk.Action{Do: desk.MarkDone, ID: k.Key, Name: k.Title}) }).Disabled(m.locked)
		} else if mine && !k.Ended.IsZero() {
			button(t.NotYet, icons.RotateCcw, plain, func() { m.Do(desk.Action{Do: desk.MarkOpen, ID: k.Key, Name: k.Title}) }).Disabled(m.locked)
		}
		if label := m.T.OpenChat[k.App]; label != "" && k.Chat != "" && m.chatOpens(k.App) {
			button(label, icons.ExternalLink, plain, func() { m.Do(desk.Action{Do: desk.OpenChat, ID: k.Chat, App: k.App, Name: k.Name}) })
		}
		if k.Session != "" && m.sessionOpens() {
			button(m.T.OpenSession, icons.SquareTerminal, plain, func() { m.Do(desk.Action{Do: desk.Open, ID: k.Session, Name: k.SessionName}) })
		}
	})
}

// endedOn says when something was over that was not at the end of its day.
func (m *Model) endedOn(k desk.Fate) string {
	t := m.T.Daily
	if k.Ended.IsZero() {
		return ""
	}
	day := words.DateOf(m.T.Locale, dateOf(k.EndedDay))
	if k.EndedBy == "answer" {
		return t.Answered(day)
	}
	return t.EndedOn(day)
}

// whom says how something stands that is not over.
func (m *Model) whom(who string, k desk.Fate) {
	t := m.T.Daily
	switch {
	case who == "me":
		pill(t.WaitsYou, toneAccent)
	case k.Quiet:
		pill(t.NoNews, toneQuiet)
	case who == "":
		pill(t.Going, toneQuiet)
	default:
		pill(t.Waits(who), toneWait).Style(s.MaxWidth(200))
	}
}

// finish is the button that says that it is over.
func (m *Model) finish(state string, k desk.Fate, name string) {
	if state == "done" || k.Key == "" || m.day.Peek().Old {
		return
	}
	label := m.T.Daily.Finish
	b := iconButton(icons.Check, label+" "+name, func() { m.Do(desk.Action{Do: desk.MarkDone, ID: k.Key, Name: name}) }).Tooltip(label).Disabled(m.locked)
	if onPhone {
		b.Style(s.Width(40), s.Height(40))
	}
}

func (m *Model) decided(k desk.Decided) {
	t := m.T.Daily
	icon, look, said := icons.Check, toneGood, t.Yes
	switch k.How {
	case "no":
		icon, look, said = icons.X, toneQuiet, t.No
	case "words":
		icon, look, said = icons.MessageCircle, toneAccent, t.Said(k.Words)
	}
	ui.Row().Style(s.Gap(12), s.Padding(6, 0)).Children(func() {
		glyph(icon, look, 24)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(k.Text).Style(normal)
			ui.Text(dotted(said, words.Clock(k.At), k.Name)).Style(small)
		})
	})
}
