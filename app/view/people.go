package view

import (
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

func (m *Model) people() {
	t := m.T
	column(t.People, func() { ui.Segmented(m.peopleTab, t.PeopleTab, t.RulesTab).Label(t.People) })
	ui.DynamicOn(m.peopleTab.Get, func(tab int) {
		if tab == 1 {
			m.rules()
		} else {
			m.contacts()
		}
	})
}

// tags are all there are to choose from.
func (m *Model) tags() []string {
	out := slices.Clone(m.T.PresetTags)
	for _, r := range m.snap.Peek().Rules {
		if !slices.Contains(out, r.Tag) {
			out = append(out, r.Tag)
		}
	}
	return out
}

func tagLabel(text string, ink s.Color) {
	ui.Text(text).Style(s.FontSize(12), s.TextColor(ink), s.NoWrap(true))
}

var tagShape = s.Of(s.Direction(s.Horizontal), s.Align(s.Center), s.Height(24), s.Padding(0, 8), s.Radius(6), s.NoShrink(true))

// chip is a tag. A guess of the AI has a dashed edge, and a click judges it.
func (m *Model) chip(tag desk.Tag) {
	t := m.T
	if tag.Sure {
		ui.Row().Style(tagShape, s.Background(accentTint)).Children(func() { tagLabel(tag.Text, accent) })
		return
	}
	judge := func(v desk.Verb) func() { return func() { m.Do(desk.Action{Do: v, ID: tag.ID}) } }
	ui.ButtonBase().Label(t.Guess+" "+tag.Text).Tooltip(t.Guess).
		Style(tagShape, s.BorderWidth(1), s.BorderStyle(s.Dashed), s.BorderColor(s.Palette.BorderStrong), s.Hover(s.Background(quiet))).
		Menu(func(menu *ui.Menu) {
			menu.Item(t.Right).OnClick(judge(desk.Right))
			menu.Item(t.Wrong).OnClick(judge(desk.Wrong))
		}).Children(func() { tagLabel(t.Guessed(tag.Text), gray) })
}

func (m *Model) contacts() {
	t := m.T
	query := ui.NewSignal("")
	of := func() []desk.Contact {
		return slices.DeleteFunc(slices.Clone(m.snap.Get().Contacts), func(c desk.Contact) bool {
			return c.Me || !matches(c.Name, query.Get()) && !slices.ContainsFunc(c.Tags, func(x desk.Tag) bool { return matches(x.Text, query.Get()) })
		})
	}
	sheet(func() {
		ui.SearchField(query).Placeholder(t.SearchPeople).Label(t.SearchPeople).Style(s.Height(34))
		ui.Show(func() bool { return len(of()) > 0 }, func() {
			ui.Column().Style(card).Children(func() {
				ui.For(of, func(c desk.Contact) string { return c.ID }, func(c desk.Contact) {
					between(func() bool { l := of(); return len(l) == 0 || l[0].ID == c.ID })
					m.person(c)
				})
			})
		}, func() { nothing(icons.Users, t.NoMatch, "", nil) })
	})
}

func (m *Model) person(c desk.Contact) {
	t := m.T
	now := func() desk.Contact { return m.contactOf(c.ID) }
	do := func(v desk.Verb, id, tag string) func() {
		return func() { m.Do(desk.Action{Do: v, ID: id, App: c.App, Name: c.Name, Tag: tag}) }
	}
	ui.Row().Style(row, s.Padding(9, 16), s.Gap(8)).Children(func() {
		face(c.Name, false, 32)
		ui.Row().Style(s.Grow(1), s.MinWidth(0), s.Gap(6), s.Padding(0, 0, 0, 4)).Children(func() {
			ui.Text(c.Name).Style(strong, oneLine)
			ui.Show(func() bool { return now().Trusted }, func() { pill(t.Trusted, toneGood) })
		})
		ui.For(func() []desk.Tag { return now().Tags }, func(x desk.Tag) string { return x.ID }, m.chip)
		button(t.Tags, icons.Tag, bare, nil).Disabled(m.locked).Label(t.Tags + " " + c.Name).Menu(func(menu *ui.Menu) {
			x := ui.Untrack(now)
			for _, tag := range m.tags() {
				if c.App != desk.Lark {
					break // tags are for people in Lark
				}
				has := find(x.Tags, func(y desk.Tag) bool { return y.Text == tag })
				if has.Sure {
					menu.Item(tag).Checked(true).OnClick(do(desk.Wrong, has.ID, ""))
				} else if has.ID != "" {
					menu.Item(tag).Checked(false).OnClick(do(desk.Right, has.ID, ""))
				} else {
					menu.Item(tag).Checked(false).OnClick(do(desk.AddTag, c.ID, tag))
				}
			}
			if c.App == desk.Lark {
				menu.Separator()
			}
			if x.Trusted {
				menu.Item(t.TrustPerson).Checked(true).OnClick(do(desk.Distrust, c.ID, ""))
			} else {
				menu.Item(t.TrustPerson).Checked(false).OnClick(do(desk.Trust, c.ID, ""))
			}
		})
	})
}

var ruleOrder = []string{string(desk.RuleOff), string(desk.RuleAsks), string(desk.RuleAll)}

func (m *Model) rules() {
	t := m.T
	sheet(func() {
		ui.Column().Style(s.Gap(10)).Children(func() {
			ui.Text(t.RulesSub).Style(normal, s.TextColor(s.Palette.TextMuted), s.Padding(0, 4))
			ui.Column().Style(card).Children(func() {
				ui.For(func() []string {
					var out []string
					for _, r := range m.snap.Get().Rules {
						out = append(out, r.Tag)
					}
					return out
				}, func(x string) string { return x }, func(tag string) {
					now := func() desk.TagRule {
						return find(m.snap.Get().Rules, func(r desk.TagRule) bool { return r.Tag == tag })
					}
					ui.Row().Style(row, s.Padding(10, 16)).Children(func() {
						ui.Row().Style(s.Width(120), s.NoShrink(true)).Children(func() { m.chip(desk.Tag{Text: tag, Sure: true}) })
						ui.Text(func() string { return t.RuleCount(now().People) }).Style(small, digits, s.Grow(1))
						v := ui.NewSignal(string(ui.Untrack(now).Rule))
						ui.Watch(func() string { return string(now().Rule) }, func(r, _ string) { v.Set(r) })
						ui.SelectNamed(v, ruleOrder, func(r string) string { return t.Rules[desk.Rule(r)] }).Label(tag).Disabled(m.locked).Style(s.Width(270)).
							OnChange(func() { m.Do(desk.Action{Do: desk.SetRule, Tag: tag, Rule: desk.Rule(v.Peek())}) })
					})
					line()
				})
				draft := ui.NewSignal("")
				ui.Row().Style(row, s.Padding(10, 16)).Children(func() {
					ui.TextInput(draft).Placeholder(t.OwnTag).OnSubmit(func() {
						if v := strings.TrimSpace(draft.Peek()); v != "" {
							m.Do(desk.Action{Do: desk.SetRule, Tag: v, Rule: desk.RuleOff})
							draft.Set("")
						}
					}).Label(t.OwnTag).Style(s.Width(200), s.Height(30), s.FontSize(13))
				})
			})
			ui.Text(t.RulesNote).Style(small, s.Padding(0, 4))
		})
	})
}
