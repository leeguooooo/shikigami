package view

import (
	"cmp"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/credits"
	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// madeAll is the first page and madeInside the list of packages; any other
// value of madeOn is the key of the package whose licence is read.
const (
	madeAll    = "all"
	madeInside = "inside"
)

// madeWith opens the page about what Shikigami is made with.
func (m *Model) madeWith() {
	m.madeOn.Set(madeAll)
	if m.snap.Peek().Made != nil && !m.locked.Peek() {
		m.Do(desk.Action{Do: desk.LookMade})
	}
}

// under is the head of a page that is reached from another one.
func under(title, back string, leave func()) {
	ui.Column().DragWindow().Style(s.Height(barHeight), s.NoShrink(true)).Children(func() {
		ui.Row().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Height(barHeight), s.Padding(0, 24, 0, 22), s.Gap(4), s.Align(s.Center)).Children(func() {
			iconButton(icons.ChevronLeft, back, leave)
			ui.Text(title).Style(strong, s.TextColor(s.Palette.TextMuted))
		})
	})
}

func (m *Model) madePage() {
	t := m.T.Made
	under(t.Title, t.Back, func() { m.madeOn.Set("") })
	sheet(func() {
		for _, ours := range []bool{true, false} {
			section(map[bool]string{true: t.Ours, false: t.Others}[ours], func() {
				ui.DynamicOn(m.madeAI, func(ai string) {
					n := 0
					for _, w := range credits.Works() {
						if w.Ours != ours || w.AI && w.ID != ai {
							continue
						}
						if n++; n > 1 {
							line()
						}
						m.worksWith(w)
					}
				})
				if ours && !onPhone && m.host == nil {
					line()
					setting(t.Tools, t.ToolsSub, func() { button(t.OpenTools, nil, plain, func() { m.Go(pageTools) }) })
				}
			})
		}
		section(m.T.AppName, func() {
			for i, x := range [][2]string{{t.Project, repo}, {t.Changes, repo + "/releases"}, {t.Report, repo + "/issues/new"}} {
				if i > 0 {
					line()
				}
				m.linkRow(x[0], x[1])
			}
			line()
			m.inRow(t.BuiltN(len(credits.Packages())), t.BuiltSub, func() {
				m.madeFind.Set("")
				m.madeOn.Set(madeInside)
			})
		})
	})
}

// inside lists the packages, by name.
func (m *Model) inside() {
	t := m.T.Made
	under(t.Built, t.Back, func() { m.madeOn.Set(madeAll) })
	sheet(func() {
		ui.SearchField(m.madeFind).Placeholder(t.Find).Label(t.Find).Style(s.Height(34))
		ui.DynamicOn(m.madeFind.Get, func(find string) {
			find = strings.ToLower(strings.TrimSpace(find))
			var found []credits.Package
			for _, p := range credits.Packages() {
				if strings.Contains(strings.ToLower(p.Name+" "+p.Licence), find) {
					found = append(found, p)
				}
			}
			if len(found) == 0 {
				ui.Text(m.T.NoMatch).Style(small, s.Padding(12, 16))
				return
			}
			section(t.BuiltN(len(found)), func() {
				for i, p := range found {
					if i > 0 {
						line()
					}
					m.inRow(p.Name, dotted(p.Licence, m.partsOf(p)), func() { m.madeOn.Set(p.Key()) }).Label(p.Key())
				}
			})
		})
	})
}

// inRow is a line that leads further in.
func (m *Model) inRow(name, sub string, open func()) ui.Element {
	return ui.ButtonBase().Label(name).OnClick(open).Style(row, s.Width(s.Fill), s.Justify(s.Start), s.Hover(s.Background(s.Palette.SurfaceHover))).Children(func() {
		ui.Column().Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(name).Style(strong)
			ui.Text(sub).Style(small)
		})
		ui.Icon(icons.ChevronRight).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
	})
}

func (m *Model) linkRow(name, page string) {
	ui.Row().Style(row).Children(func() {
		ui.Text(name).Style(strong, s.Grow(1), s.MinWidth(0))
		button(m.T.Made.Open, icons.ExternalLink, plain, func() { m.visit(page) }).Label(name)
	})
}

func (m *Model) visit(page string) {
	if err := m.Browse(page); err != nil {
		m.fail(err)
	}
}

func (m *Model) madeAI() string {
	if x := m.snap.Get().Made; x != nil {
		return x.AI
	}
	return ""
}

// worksWith is one program. A press opens the page of its project.
func (m *Model) worksWith(w credits.Work) {
	t := m.T.Made
	// What is there: nothing is said before it was looked.
	there := func() string {
		x := m.snap.Get().Made
		if x == nil || !x.Looked {
			return ""
		}
		if v, ok := x.Here[w.ID]; ok {
			return cmp.Or(v, t.Here)
		}
		return t.Absent
	}
	ui.ButtonBase().Label(w.Name).OnClick(func() { m.visit(w.URL) }).Style(row, s.Width(s.Fill), s.Justify(s.Start), s.Hover(s.Background(s.Palette.SurfaceHover))).Children(func() {
		ui.Column().Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(w.Name).Style(strong)
			ui.Text(w.Says(m.T.Locale)).Style(small)
		})
		ui.Text(there).Style(small, digits, s.NoWrap(true), s.NoShrink(true))
		ui.Icon(icons.ExternalLink).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
	})
}

func (m *Model) partsOf(p credits.Package) string {
	var in []string
	for _, x := range p.In {
		in = append(in, m.T.Made.In[x])
	}
	return strings.Join(in, ", ")
}

// licence is the page of one package.
func (m *Model) licence(key string) {
	t := m.T.Made
	under(t.Built, t.Back, func() { m.madeOn.Set(madeInside) })
	p, ok := credits.Find(key)
	if !ok {
		return
	}
	sheet(func() {
		section(p.Key(), func() {
			setting(p.Licence, m.partsOf(p), func() { button(t.Page, icons.ExternalLink, plain, func() { m.visit(p.URL) }) })
			line()
			ui.Text(p.Text()).Style(small, s.Padding(12, 16)).Selectable()
		})
	})
}
