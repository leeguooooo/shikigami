package view

import (
	"context"
	"slices"
	"strings"
	"unicode/utf16"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// The people sheet can supply its close action. A visit from memory already
// has its own Back button and must not change the desktop selection.
func (m *Model) folkCard(x desk.Card, open func(), dismiss ...func()) {
	k, t, w := x.Person, m.T, &webbing{Model: m}
	ui.Row().Style(s.Gap(13), s.Align(s.Center), s.NoShrink(true)).Children(func() {
		m.contactPortrait(k.ID, k.Name, 52)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(3)).Children(func() {
			ui.Text(k.Name).Style(s.FontSize(18), s.FontWeight(s.Semibold), s.LineHeight(1.3), oneLine).Selectable()
			ui.Row().Style(s.Gap(6), s.Wrap(true), s.Align(s.Center)).Children(func() {
				if nick := nicks(k); nick != "" {
					ui.Text(nick).Style(small, s.FontSize(12), s.MaxWidth(s.Fill), oneLine)
				}
				for _, c := range sorts {
					if k.In(c) {
						pill(w.circleName(c), circleInk[c])
					}
				}
				if k.Left != "" {
					pill(t.Net.Left, goneTone)
				}
				var apps []string
				for _, side := range k.Sides {
					if app := t.Net.Apps[side.App]; app != "" && !slices.Contains(apps, app) {
						apps = append(apps, app)
					}
				}
				if len(apps) > 0 {
					ui.Text(dotted(apps...)).Style(small, s.FontSize(12), s.MaxWidth(s.Fill))
				}
			})
		})
		if len(dismiss) > 0 && dismiss[0] != nil {
			iconButton(icons.X, t.Net.Close, dismiss[0])
		}
	})
	if k.Left != "" {
		ui.Text(func() string { return t.Net.LeftSeen(w.since(k.Left)) }).Style(small, s.Margin(10, 0, 0, 0))
	}
	if k.Gist.Text != "" {
		ui.Text(k.Gist.Text).Style(s.FontSize(13), s.LineHeight(1.6), s.Margin(15, 0, 5, 0)).Selectable()
	}
	first := slices.IndexFunc(k.Sides, func(x desk.Side) bool { return x.Key != "" })
	edit := func() bool { return first >= 0 && m.canEditFolk() }
	m.contactContext(func() desk.Known { return k }, nil)
	m.phoneImpressions(k, first, edit)
	m.phoneCardMap(k, open)
	ui.Column().Style(s.Margin(8, 0, 0, 0), s.NoShrink(true)).Children(func() {
		ui.Show(edit, func() {
			ui.Column().Style(s.Align(s.End), s.NoShrink(true)).Children(func() { m.editFolk(k) })
		})
		m.folkDetails(x)
	})
}

func (m *Model) phoneImpressions(k desk.Known, first int, edit func() bool) {
	t := m.T.Recall
	var moments []desk.Impression
	for _, x := range k.Moments {
		if x.Text != "" && x.Text != k.Gist.Text {
			moments = append(moments, x)
		}
	}
	adding := ui.NewSignal(false)
	ui.Show(func() bool { return len(moments) > 0 || edit() }, func() {
		ui.Row().Style(s.Align(s.Center), s.Margin(14, 0, 2, 0), s.MinHeight(30)).Children(func() {
			ui.Text(t.Title).Style(s.FontSize(14), s.FontWeight(s.Semibold), s.Grow(1), s.MinWidth(0))
			ui.Show(edit, func() {
				button(t.Note, icons.Plus, bare, func() { adding.Set(!adding.Peek()) }).Style(s.Padding(0, 12), s.Height(30))
			})
		})
	})
	ui.Show(func() bool { return edit() && adding.Get() }, func() {
		side := k.Sides[first]
		draft := ui.NewSignal("")
		valid := func() bool {
			v := strings.TrimSpace(draft.Get())
			return v != "" && len(utf16.Encode([]rune(v))) <= 200
		}
		save := func() {
			if ui.Untrack(edit) && ui.Untrack(valid) {
				m.phoneEdit(desk.Action{Do: desk.NoteSet, ID: side.Key, Tag: "recall", Text: strings.TrimSpace(draft.Peek()), Name: dotted(m.folkAccount(k, side), t.Title, t.Note)})
			}
		}
		ui.Text(m.folkAccount(k, side)).Style(small)
		ui.TextInput(draft).Placeholder(t.Hint).OnSubmit(save).Label(t.Note).Style(s.Width(s.Fill), s.Height(44), s.FontSize(16))
		ui.Row().Style(s.Justify(s.End)).Children(func() {
			button(m.T.Cancel, nil, bare, func() { adding.Set(false) })
			button(m.T.Folks.Save, nil, bare, save).Disabled(func() bool { return !valid() || !edit() })
		})
	})
	all := ui.NewSignal(false)
	w := &webbing{Model: m}
	ui.DynamicOn(all.Get, func(expanded bool) {
		list := moments
		if !expanded {
			list = list[:min(len(list), momentsShown)]
		}
		for _, x := range list {
			ui.Row().Style(s.Align(s.Start), s.Gap(8), s.Padding(5, 0), s.NoShrink(true)).Children(func() {
				ui.Box().Style(s.Width(4), s.Height(4), s.Radius(2), s.Margin(8, 2, 0, 0), s.Background(gray), s.NoShrink(true))
				text := x.Text
				if !x.Sure {
					text = t.Likely + " " + text
				}
				unsure(text, "")
				if x.Day != "" {
					ui.Text(func() string { return w.since(x.Day) }).Style(small, s.FontSize(12), s.NoWrap(true), s.NoShrink(true))
				}
			})
		}
		if len(moments) > momentsShown {
			label := t.More(len(moments) - momentsShown)
			if expanded {
				label = t.Less
			}
			button(label, nil, bare, func() { all.Set(!expanded) }).Style(s.AlignSelf(s.Start))
		}
	})
}

func (m *Model) phoneCardMap(k desk.Known, open func()) {
	t := m.T.Memory
	service, ok := m.svc.(desk.PhoneLibrary)
	ui.DynamicOn(func() string {
		x := m.snap.Get()
		if x.PhoneLibrary && ok {
			return "map"
		}
		if x.PhoneMemory || x.PhoneLibrary {
			return "list"
		}
		return ""
	}, func(mode string) {
		if mode == "" {
			return
		}
		drawn := ui.NewSignal((*desk.Around)(nil))
		ui.Row().Style(s.Align(s.Center), s.Margin(16, 0, 6, 0)).Children(func() {
			ui.Text(t.With(k.Name)).Style(s.FontSize(14), s.FontWeight(s.Semibold), s.Grow(1), s.MinWidth(0), oneLine)
			button(func() string {
				if drawn.Get() != nil {
					return t.OpenMap
				}
				return t.Title
			}, nil, bare, open).Style(s.Height(30), s.Padding(0, 12))
		})
		if mode != "map" {
			return
		}
		ctx, cancel := context.WithCancel(context.Background())
		ui.OnCleanup(cancel)
		go func() {
			page, err := service.Library(ctx, "map", k.ID, "person", "", 0)
			a := page.Around
			if err != nil || a.Centre == nil || a.Centre.Kind != "person" || len(a.Near) == 0 {
				return
			}
			// Only person and matter nodes from the paired projection belong
			// in this preview. Never pass source fields to the desktop renderer.
			nodes := func(list []desk.Mote, kind string) (out []desk.Mote) {
				for _, n := range list {
					if n.Kind != kind || n.Name == "" {
						continue
					}
					v := desk.Mote{Kind: kind, ID: n.ID, Name: n.Name, State: n.State, Close: n.Close}
					if n.Waits == "me" {
						v.Waits = n.Waits
					}
					out = append(out, v)
				}
				return out
			}
			a = desk.Around{
				Centre: &desk.Mote{Kind: "person", ID: k.ID, Name: k.Name},
				Near:   nodes(a.Near, "matter"), Rest: nodes(a.Rest, "matter"), Far: nodes(a.Far, "person"),
			}
			if len(a.Near) == 0 {
				return
			}
			m.post(func() {
				if ctx.Err() == nil {
					drawn.Set(&a)
				}
			})
		}()
		ui.DynamicOn(drawn.Get, func(a *desk.Around) {
			if a != nil {
				(&webbing{Model: m}).smallMap(*a, open)
			}
		})
	})
}
