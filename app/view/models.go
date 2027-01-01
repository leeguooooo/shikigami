package view

import (
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
)

// modelWide is the width of the two choices of an AI and its model.
const modelWide = 300

// modelsKey changes with what there is to choose.
func modelsKey(x *desk.AI) string {
	if x == nil {
		return ""
	}
	key := x.On + "/" + x.Model
	for _, y := range x.Found {
		if y.Ready {
			key += " " + y.ID + "/" + y.Own + "/" + y.Light + "/" + itoa(len(y.Models)) + "/" + itoa(len(y.Offers))
		}
	}
	if x.Sorter != nil {
		key += " s " + x.Sorter.ID + "/" + x.Sorter.Model
		if x.Sorter.Own {
			key += desk.OwnModel
		}
	}
	if x.Spare != nil {
		key += " r " + x.Spare.ID + "/" + x.Spare.Model
	}
	return key
}

// readyOr are the AIs that can be used, and the one that is.
func readyOr(x *desk.AI, on string) (ids []string) {
	for _, y := range x.Found {
		if y.Ready || y.ID == on {
			ids = append(ids, y.ID)
		}
	}
	if on != "" && !slices.Contains(ids, on) {
		ids = append([]string{on}, ids...)
	}
	return ids
}

// nameOf is what an AI is called, also one that is not found any more.
func nameOf(x *desk.AI, id string) string {
	if y, ok := x.Of(id); ok {
		return y.Name
	}
	switch {
	case x.Spare != nil && x.Spare.ID == id:
		return x.Spare.Name
	case x.Sorter != nil && x.Sorter.ID == id:
		return x.Sorter.Name
	case x.On == id:
		return x.Name
	}
	return id
}

// modelsOf are the models to choose in an AI, and what each is called. Without
// one the AI takes the model of its own settings; one that sorts takes its
// small one, where it has one.
func (m *Model) modelsOf(x *desk.AI, id, now string, sorts bool) (ids []string, name func(string) string) {
	t := m.T.AI
	y, _ := x.Of(id)
	switch {
	case len(y.Models) > 0:
		if sorts && id == x.On {
			ids = append(ids, desk.OwnModel)
		}
		ids = append(ids, y.Models...)
	case sorts && y.Light != "":
		ids = append(ids, "", desk.OwnModel)
	case sorts:
		ids = append(ids, desk.OwnModel)
	default:
		ids = append(ids, "")
	}
	for _, o := range y.Offers {
		ids = append(ids, o.ID)
	}
	if !slices.Contains(ids, now) {
		ids = append(ids, now)
	}
	return ids, func(v string) string {
		switch {
		case v == "" && sorts && y.Light != "":
			return t.Auto(y.Light)
		case v == desk.OwnModel && id == x.On:
			return t.Same
		case v == "" || v == desk.OwnModel:
			return t.Own(nameOf(x, id), y.Own)
		}
		i := slices.IndexFunc(y.Offers, func(o desk.Offer) bool { return o.ID == v })
		if i < 0 {
			return v
		}
		return dotted(y.Offers[i].Name, t.Kinds[y.Offers[i].Kind])
	}
}

// usual is the model that an AI begins with when it is chosen.
func usual(x *desk.AI, id string, sorts bool) string {
	y, _ := x.Of(id)
	if sorts && id == x.On && len(y.Models) > 0 {
		return desk.OwnModel
	}
	return first(y.Models)
}

// sorting is the model in use for sorting, as modelsOf names it.
func sorting(x *desk.AI) string {
	y, _ := x.Of(x.Sorter.ID)
	if x.Sorter.Model == "" && (x.Sorter.Own || y.Light == "") {
		return desk.OwnModel
	}
	return x.Sorter.Model
}

// whichModel has an AI chosen, and below it the model.
func (m *Model) whichModel(label string, x *desk.AI, ids []string, on, model string, sorts bool, set func(id, model string)) {
	ui.Column().Style(s.Gap(6), s.NoShrink(true)).Children(func() {
		m.pick(label, ids, modelWide, func() string { return on }, func(id string) string {
			if id == "" {
				return m.T.AI.SpareOff
			}
			return nameOf(x, id)
		}, func(id string) { set(id, usual(x, id, sorts)) })
		if on == "" {
			return
		}
		if of, name := m.modelsOf(x, on, model, sorts); len(of) > 1 {
			m.pick(label+" "+m.T.AI.Model, of, modelWide, func() string { return model }, name, func(v string) { set(on, v) })
		}
	})
}

// sorterSetting is who sorts and finds.
func (m *Model) sorterSetting() {
	t := m.T.AI
	ui.Show(func() bool { x := m.snap.Get().AI; return x != nil && x.Sorter != nil }, func() {
		m.item("small", func() {
			setting(t.Tidy, t.TidySub, func() {
				ui.DynamicOn(func() string { return modelsKey(m.snap.Get().AI) }, func(string) {
					x := ui.Untrack(m.snap.Get).AI
					if x == nil || x.Sorter == nil {
						return
					}
					m.whichModel(t.Tidy, x, readyOr(x, x.Sorter.ID), x.Sorter.ID, sorting(x), true, func(id, model string) {
						m.Do(desk.Action{Do: desk.SortWith, ID: id, Text: model})
					})
				})
			})
		})
		line()
	})
}

// refusedModels says which of the picked models the account may not use.
func (m *Model) refusedModels() {
	said := func() string {
		x := m.snap.Get().AI
		if x == nil {
			return ""
		}
		var out []string
		for _, y := range x.Refused {
			out = append(out, m.T.AI.Refused(y.Name, y.Model))
		}
		return strings.Join(out, "\n")
	}
	ui.Show(func() bool { return said() != "" }, func() {
		ui.Column().Style(s.Padding(0, 16, 14, 16)).Children(func() { ui.Text(said).Style(small, s.TextColor(amber)) })
	})
}

// keepReading is what can be done while the reading stands still for want of the AI:
// go on with what is left of the allowance, or with another AI or model.
func (w *webbing) keepReading(r desk.Reading) {
	l := w.T.Learn
	ui.Row().Style(s.Gap(10), s.Align(s.Center), s.Wrap(true), s.Margin(4, 0, 0, 0)).Children(func() {
		if r.Goes {
			button(l.GoOn, nil, primary, func() { w.Do(desk.Action{Do: desk.LearnOn, App: r.App}) }).Disabled(w.locked)
		}
		if x := ui.Untrack(w.snap.Get).AI; x != nil && x.Sorter != nil {
			button(l.Else, nil, plain, func() { w.swapping.Set(&desk.Action{Do: desk.LearnOn, App: r.App}) }).Disabled(w.locked)
		}
	})
	if r.Goes {
		how := l.NoTell
		if !r.Until.IsZero() {
			how = l.All(r.Spare, w.at(r.Until))
		}
		ui.Text(dotted(l.Takes(r.Left), how)).Style(small)
	}
}

// swap asks which AI and model read on.
func (m *Model) swap() {
	l := m.T.Learn
	ui.DialogFor(m.swapping, func(a *desk.Action, panel ui.Element) {
		panel.Label(l.Whom).Style(s.Width(440), s.Padding(24), s.Gap(8), s.Radius(14))
		ui.Text(l.Whom).Style(s.FontSize(16), s.FontWeight(s.Semibold), s.LineHeight(1.45))
		ui.Text(l.WhomSub).Style(normal, s.TextColor(s.Palette.TextMuted))
		x := ui.Untrack(m.snap.Get).AI
		if x == nil || x.Sorter == nil {
			return
		}
		// Another one than that which stopped, where there is one.
		to := picked{x.Sorter.ID, sorting(x)}
		ids := readyOr(x, x.Sorter.ID)
		if i := slices.IndexFunc(ids, func(id string) bool { return id != x.Sorter.ID }); i >= 0 {
			to = picked{ids[i], usual(x, ids[i], true)}
		}
		p := ui.NewSignal(to)
		ui.Column().Style(s.Gap(8), s.Margin(8, 0, 0, 0)).Children(func() {
			ui.DynamicOn(func() string { return p.Get().id }, func(id string) {
				ai := ui.NewSignal(id)
				ui.SelectNamed(ai, ids, func(v string) string { return nameOf(x, v) }).Label(m.T.AI.Tidy).Style(s.Width(s.Fill)).
					OnChange(func() { p.Set(picked{ai.Peek(), usual(x, ai.Peek(), true)}) })
				model := ui.NewSignal(p.Peek().model)
				of, name := m.modelsOf(x, id, model.Peek(), true)
				ui.SelectNamed(model, of, name).Label(m.T.AI.Model).Style(s.Width(s.Fill)).OnChange(func() { p.Set(picked{id, model.Peek()}) })
			})
		})
		ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(12, 0, 0, 0)).Children(func() {
			button(m.T.Cancel, nil, plain, func() { m.swapping.Set(nil) }).Focus()
			button(l.Go, nil, primary, func() {
				m.swapping.Set(nil)
				do := *a
				do.ID, do.Text = p.Peek().id, p.Peek().model
				m.Do(do)
			})
		})
	})
}
