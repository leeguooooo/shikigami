package view

import (
	"os"
	"slices"
	"strconv"
	"strings"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// box is never nil, as mailbox.
func (m *Model) box() desk.Toolbox {
	if x := m.snap.Get().Tools; x != nil {
		return *x
	}
	return desk.Toolbox{}
}

func (m *Model) toolOf(id string) desk.Tool {
	return find(m.box().Items, func(t desk.Tool) bool { return t.ID == id })
}

func inGroup(all []desk.Tool, group string) []desk.Tool {
	var out []desk.Tool
	for _, t := range all {
		if t.Group == group {
			out = append(out, t)
		}
	}
	return out
}

// showTool opens the page of one tool, or goes back to all with "".
func (m *Model) showTool(id string) {
	m.toolOn.Set(id)
	if id != "" && !m.locked.Peek() {
		m.Do(desk.Action{Do: desk.ToolLook, ID: id})
	}
}

// tools is what else the AI could do, and the page of one of them.
func (m *Model) tools() {
	if !m.locked.Peek() {
		m.Do(desk.Action{Do: desk.ToolsList})
	}
	ui.DynamicOn(m.toolOn.Get, func(id string) {
		if id != "" {
			m.tool(id)
			return
		}
		m.toolbox()
	})
}

func (m *Model) toolbox() {
	t := m.T.Tools
	column(t.Title, nil)
	sheet(func() {
		m.toolTrouble("")
		m.restExtras()
		ui.DynamicOn(func() string { // drawn anew only when there are other tools, not when one of them stands otherwise
			var ids strings.Builder
			for _, x := range m.box().Items {
				ids.WriteString(x.Group + "/" + x.ID + " ")
			}
			return ids.String()
		}, func(ids string) {
			if ids == "" {
				ui.DynamicOn(func() bool { x := m.box().Trouble; return x != nil && x.What == "list" }, func(bad bool) {
					if bad {
						nothing(icons.Unplug, t.NoList, t.NoListSub, func() { button(t.Again, icons.RefreshCw, primary, m.press(desk.ToolsList, "", "")).Disabled(m.locked) })
						return
					}
					ui.Row().Label(t.Loading).Style(s.Gap(10), s.Padding(48, 0), s.Align(s.Center), s.Justify(s.Center)).Children(func() {
						ui.Spinner().Style(s.Width(18), s.Height(18))
						ui.Text(t.Loading).Style(small)
					})
				})
				return
			}
			all := ui.Untrack(m.box)
			for _, g := range all.Groups {
				list := inGroup(all.Items, g.ID)
				if len(list) == 0 {
					continue
				}
				switch g.ID {
				case "start":
					m.lead(g.Title, list[0].ID)
					list = list[1:]
					if len(list) > 0 {
						m.grid("", list)
					}
				case "more":
					m.rest(g.Title, list)
				default:
					m.grid(g.Title, list)
				}
			}
			ui.Text(t.Footer).Style(small, s.Padding(0, 4), s.Margin(-12, 0, 0, 0))
		})
		m.plugins()
	})
}

// toolTrouble says what did not work, on every page or on that of one tool.
func (m *Model) toolTrouble(id string) {
	t := m.T.Tools
	what := func() string {
		x := m.box().Trouble
		if x == nil || x.What == "list" || id != "" && x.ID != id {
			return ""
		}
		text := t.Troubles[x.What]
		if id == "" {
			text = dotted(m.toolOf(x.ID).Title, text)
		}
		return text
	}
	ui.DynamicOn(what, func(text string) {
		if text != "" {
			notice(text, func() { button(t.Close, nil, bare, m.press(desk.ToolCalm, "", "")).Disabled(m.locked) })
		}
	})
}

func toolPaint(p *ui.Painter, r ui.Rect, x desk.Tool, radius float32) {
	from, to := toolInk(x)
	p.FillGradient(r, ui.LinearGradient{From: from, To: to, Angle: 145}, radius)
}

// toolInk is the tool's own two colours. What is not a colour is not drawn.
func toolInk(x desk.Tool) (from, to s.Color) {
	from, to = s.Hex("#5b6474"), s.Hex("#343a45")
	if len(x.Colors) == 2 && isHex(x.Colors[0]) && isHex(x.Colors[1]) {
		from, to = s.Hex(x.Colors[0]), s.Hex(x.Colors[1])
	}
	return from, to
}

func isHex(c string) bool {
	if len(c) != 7 || c[0] != '#' {
		return false
	}
	_, err := strconv.ParseUint(c[1:], 16, 32)
	return err == nil
}

// tile is the tool's picture.
func tile(x desk.Tool, size float32) ui.Element {
	e := ui.Box().Style(s.Width(size), s.Height(size), s.NoShrink(true), s.Align(s.Center), s.Justify(s.Center))
	e.Draw(func(p *ui.Painter, r ui.Rect) {
		toolPaint(p, r, x, size*.27)
		p.Clip(r, size*.27, func() { disc(p, r.X+r.W*.85, r.Y+r.H*.1, r.W*.5, veil(.10)) })
	}).Children(func() {
		ui.Icon(icons.Named(x.Icon)).Style(s.Width(size*.52), s.Height(size*.52), s.TextColor(white))
	})
	return e
}

// lead is the one to begin with, over the width of the page.
func (m *Model) lead(title, id string) {
	t := m.T.Tools
	ui.DynamicOn(func() toolSeen { return m.seen(id) }, func(at toolSeen) {
		x := ui.Untrack(func() desk.Tool { return m.toolOf(id) })
		_, deep := toolInk(x)
		ui.Row().Style(s.Height(236), s.Radius(18), s.NoShrink(true), s.Overflow(s.Clip), s.Padding(26, 28), s.Align(s.Stretch)).Draw(func(p *ui.Painter, r ui.Rect) {
			toolPaint(p, r, x, 18)
			p.Clip(r, 18, func() {
				disc(p, r.X+r.W*.80, r.Y+r.H*.42, r.H*.95, veil(.06))
				disc(p, r.X+r.W*.80, r.Y+r.H*.42, r.H*.62, veil(.06))
				if id == "chrome-use" && r.W > 640 {
					browser(p, ui.Rect{X: r.X + r.W - 344, Y: r.Y + 38, W: 380, H: 250}, .82, t.Art)
				}
			})
		}).Children(func() {
			ui.Column().Style(s.Width(350), s.MaxWidth(s.Fill), s.Gap(6)).Children(func() {
				ui.Text(title).Style(s.FontSize(13), s.FontWeight(s.Medium), s.TextColor(veil(.8)))
				ui.Text(x.Title).Style(s.FontSize(26), s.FontWeight(s.Bold), s.LineHeight(1.28), s.TextColor(white))
				ui.Text(x.Line).Style(s.FontSize(13), s.LineHeight(1.5), s.TextColor(veil(.84)))
				ui.Spacer()
				ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
					look := func() { m.showTool(id) }
					switch {
					case at.job != "":
						ui.Text(at.job).Style(s.FontSize(13), s.FontWeight(s.Medium), s.TextColor(white))
						soft(t.Look, look)
					case x.Unsupported:
						ui.Text(t.Unsupported).Style(s.FontSize(13), s.TextColor(veil(.84)))
						soft(t.Look, look)
					case x.State == desk.ToolNone:
						pillButton(t.Install, white, deep, m.press(desk.ToolAdd, id, x.Title))
						soft(t.Look, look)
					case x.State == desk.ToolStep:
						pillButton(t.Fix, white, deep, m.press(desk.ToolFix, id, x.Title))
						ui.Text(t.Left(x.Step)).Style(s.FontSize(13), s.TextColor(veil(.84)))
					default:
						soft(t.Look, look)
						label, _ := m.toolState(x)
						ui.Text(label).Style(s.FontSize(13), s.TextColor(veil(.84)))
					}
				})
			})
		})
	})
}

// toolSeen is what a card depends on.
type toolSeen struct {
	state                                desk.ToolState
	step, job, version, latest           string
	behind, used, unsupported, sensitive bool
	title, line                          string
}

func (m *Model) seen(id string) toolSeen {
	x := m.toolOf(id)
	return toolSeen{x.State, x.Step, m.toolJob(id), x.Version, x.Latest, x.Behind, len(x.Uses) > 0, x.Unsupported, x.Sensitive, x.Title, x.Line}
}

// toolJob is what is being done to a tool now, empty for nothing.
func (m *Model) toolJob(id string) string {
	t, j := m.T.Tools, m.box().Job
	switch {
	case j == nil || j.ID != id:
		return ""
	case j.Waits:
		return t.Waits
	}
	return map[string]string{"install": t.Adding, "upgrade": t.Renewing, "remove": t.Removing, "open": t.Opening}[j.Doing]
}

func (m *Model) toolState(x desk.Tool) (string, tone) {
	t := m.T.Tools
	switch {
	case x.State == desk.ToolReady && len(x.Uses) > 0:
		return t.Used, toneGood
	case x.State == desk.ToolReady:
		return t.Ready, toneGood
	case x.State == desk.ToolStep:
		return t.Left(x.Step), toneWait
	case x.State == desk.ToolLooking:
		return t.Checking, toneQuiet
	case x.State == desk.ToolUnclear:
		return t.Unclear, toneQuiet
	case x.Unsupported:
		return t.Unsupported, toneQuiet
	}
	return t.None, toneQuiet
}

// foot is how a tool stands and the one thing to do about it.
func (m *Model) foot(x desk.Tool, at toolSeen) {
	t := m.T.Tools
	ui.Row().Style(s.Align(s.Center), s.Gap(8), s.Height(30)).Children(func() {
		if at.job != "" {
			ui.Spinner().Style(s.Width(14), s.Height(14))
			ui.Text(at.job).Style(small)
			return
		}
		label, look := m.toolState(x)
		pill(label, look)
		ui.Spacer()
		switch {
		case x.State == desk.ToolStep:
			button(t.Fix, nil, primary, m.press(desk.ToolFix, x.ID, x.Title)).Label(t.Fix + " " + x.Title).Disabled(m.locked)
		case x.State != desk.ToolNone || x.Unsupported:
			ui.Icon(icons.ChevronRight).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted))
		case x.Sensitive:
			button(t.LookFirst, nil, plain, func() { m.showTool(x.ID) }).Label(t.LookFirst + " " + x.Title)
		default:
			button(t.Install, nil, plain, m.press(desk.ToolAdd, x.ID, x.Title)).Label(t.Install + " " + x.Title).Disabled(func() bool { return m.locked.Get() || m.box().Job != nil })
		}
	})
}

func (m *Model) grid(title string, list []desk.Tool) {
	ui.Column().Style(s.Gap(10), s.NoShrink(true)).Children(func() {
		if title != "" {
			ui.Box().Style(s.Padding(0, 4)).Children(func() { caption(title) })
		}
		if len(list) == 3 {
			ui.Row().Style(s.Gap(12), s.Align(s.Stretch)).Children(func() {
				for _, x := range list {
					m.toolCard(x.ID, true)
				}
			})
			return
		}
		for pair := range slices.Chunk(list, 2) {
			ui.Row().Style(s.Gap(12), s.Align(s.Stretch)).Children(func() {
				for _, x := range pair {
					m.toolCard(x.ID, false)
				}
				if len(pair) == 1 {
					ui.Box().Style(s.Grow(1), s.Basis(0))
				}
			})
		}
	})
}

// toolCard stands upright where three share a line.
func (m *Model) toolCard(id string, upright bool) {
	ui.Column().Style(card, s.Grow(1), s.Basis(0), s.MinWidth(0), s.Hover(s.BorderColor(s.Palette.Border))).OnClick(func() { m.showTool(id) }).Children(func() {
		ui.DynamicOn(func() toolSeen { return m.seen(id) }, func(at toolSeen) {
			x := ui.Untrack(func() desk.Tool { return m.toolOf(id) })
			ui.Column().Style(s.Grow(1), s.Padding(16), s.Gap(14)).Children(func() {
				ui.Row().Style(s.Gap(14), s.Align(s.Start), s.When(upright, s.Direction(s.Vertical), s.Align(s.Stretch))).Children(func() {
					tile(x, 48)
					ui.Column().Style(s.When(!upright, s.Grow(1)), s.MinWidth(0), s.Gap(2)).Children(func() {
						ui.Text(x.Title).Style(heading)
						ui.Text(x.Line).Style(small)
					})
				})
				ui.Spacer()
				m.foot(x, at)
			})
		})
	})
}

// rest is those that few need, folded until asked for.
func (m *Model) rest(title string, list []desk.Tool) {
	t, open := m.T.Tools, ui.NewSignal(false)
	some := make([]string, 0, 3)
	for _, x := range list[:min(3, len(list))] {
		some = append(some, x.Title)
	}
	ui.Column().Style(s.Gap(10), s.NoShrink(true)).Children(func() {
		ui.Row().Style(card, s.Direction(s.Horizontal), s.Align(s.Center), s.Gap(12), s.Padding(14, 16)).Label(title).OnClick(func() { open.Update(func(x bool) bool { return !x }) }).Children(func() {
			for i, x := range list[:min(4, len(list))] {
				e := tile(x, 28)
				if i > 0 {
					e.Style(s.Margin(0, 0, 0, -20))
				}
			}
			ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
				ui.Text(title).Style(strong)
				ui.Text(t.More(dotted(some...), len(list))).Style(small)
			})
			ui.DynamicOn(open.Get, func(on bool) {
				icon := icons.ChevronRight
				if on {
					icon = icons.ChevronDown
				}
				ui.Icon(icon).Style(s.Width(16), s.Height(16), s.TextColor(s.Palette.TextMuted))
			})
		})
		ui.Show(open.Get, func() { m.grid("", list) })
	})
}

// tool is the page of one.
func (m *Model) tool(id string) {
	t := m.T.Tools
	ui.Column().DragWindow().Style(s.Height(barHeight), s.NoShrink(true)).Children(func() {
		ui.Row().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Height(barHeight), s.Padding(0, 24, 0, 22), s.Gap(4), s.Align(s.Center)).Children(func() {
			iconButton(icons.ChevronLeft, t.Back, func() { m.showTool("") })
			ui.Text(t.Title).Style(strong, s.TextColor(s.Palette.TextMuted))
		})
	})
	now := func() desk.Tool { return m.toolOf(id) }
	sheet(func() {
		ui.DynamicOn(func() toolSeen { return m.seen(id) }, func(at toolSeen) { m.toolHead(ui.Untrack(now), at) })
		m.toolTrouble(id)
		page := func() *desk.ToolPage { return now().Page }
		ui.DynamicOn(func() string {
			if p := page(); p != nil {
				return p.Film
			}
			return ""
		}, func(path string) {
			if path != "" {
				film(path)
			}
		})
		ui.DynamicOn(func() desk.Tried {
			if x := m.box().Tried; x != nil && x.ID == id {
				return *x
			}
			return desk.Tried{}
		}, func(x desk.Tried) {
			if x.ID != "" {
				m.tried(ui.Untrack(now), x)
			}
		})
		ui.Show(func() bool { p := page(); return p != nil && len(p.Tries) > 0 && now().State == desk.ToolReady }, func() { m.tries(id) })
		ui.Show(func() bool { p := page(); return p != nil && p.Compare != nil }, func() { versus(ui.Untrack(now), t.Compare, m) })
		m.toolFacts(ui.Untrack(now))
		ui.Show(func() bool { return now().State != desk.ToolNone && m.toolJob(id) == "" }, func() {
			ui.Row().Style(s.Justify(s.End)).Children(func() {
				button(t.Remove, icons.Trash2, danger, m.press(desk.ToolRemove, id, ui.Untrack(now).Title)).Disabled(func() bool { return m.locked.Get() || m.box().Job != nil })
			})
		})
	})
}

func (m *Model) toolHead(x desk.Tool, at toolSeen) {
	t := m.T.Tools
	ui.Row().Style(s.Gap(16), s.Padding(0, 4), s.Align(s.Center), s.NoShrink(true)).Children(func() {
		tile(x, 64)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(3)).Children(func() {
			ui.Text(x.Title).Style(display)
			ui.Text(x.Line).Style(normal, s.TextColor(s.Palette.TextMuted))
			ui.Row().Style(s.Gap(8), s.Align(s.Center), s.Wrap(true)).Children(func() {
				version, cost := x.Version, t.Free
				if version == "" {
					version = x.Latest
				}
				if x.Personal {
					cost = t.Personal
				}
				newer := ""
				if x.Behind {
					newer = t.Newest(x.Latest)
				}
				label, look := m.toolState(x)
				pill(label, look)
				ui.Text(dotted(strings.TrimSpace(x.ID+" "+version), cost, newer)).Style(small)
			})
		})
		busy := func() bool { return m.locked.Get() || m.box().Job != nil }
		big := s.Of(s.Height(36), s.Padding(0, 18))
		switch {
		case at.job != "":
			ui.Spinner().Style(s.Width(16), s.Height(16))
			ui.Text(at.job).Style(small)
		case x.State == desk.ToolStep:
			button(t.Fix, nil, primary, m.press(desk.ToolFix, x.ID, x.Title)).Style(big).Disabled(busy)
		case x.State == desk.ToolNone && !x.Unsupported:
			button(t.Install, icons.Plus, primary, m.press(desk.ToolAdd, x.ID, x.Title)).Style(big).Disabled(busy)
		case x.State != desk.ToolNone && x.Behind:
			button(t.Upgrade, icons.RefreshCw, plain, m.press(desk.ToolUpgrade, x.ID, x.Title)).Style(big).Disabled(busy)
		}
	})
}

type fact struct {
	icon *ui.SVG
	look tone
	text string
}

func (m *Model) toolFacts(x desk.Tool) {
	t := m.T.Tools
	var sees, brings []fact
	for _, y := range x.Sees {
		sees = append(sees, fact{icons.Eye, toneAccent, y})
	}
	for _, y := range x.Asks {
		sees = append(sees, fact{icons.Hand, toneWait, y})
	}
	if x.Needs != "" {
		brings = append(brings, fact{icons.CircleAlert, toneWait, x.Needs})
	}
	pictures := map[string]*ui.SVG{"command": icons.SquareTerminal, "skill": icons.BookOpen, "extension": icons.Blocks, "app": icons.Download, "service": icons.RefreshCw, "phone-app": icons.Smartphone}
	for _, k := range x.Installs {
		if t.Installs[k] != "" {
			brings = append(brings, fact{pictures[k], toneQuiet, t.Installs[k]})
		}
	}
	ui.Row().Style(s.Gap(12), s.Align(s.Stretch), s.NoShrink(true)).Children(func() {
		facts(t.Sees, sees, nil)
		facts(t.Brings, brings, func() {
			if strings.HasPrefix(x.Source, "https://") {
				button(t.Source, icons.ExternalLink, bare, func() { _ = mygo.Shell.OpenExternal(x.Source) }).Style(s.AlignSelf(s.Start), s.Margin(2, 8))
			}
		})
	})
}

func facts(title string, all []fact, end func()) {
	if len(all) == 0 {
		return
	}
	ui.Column().Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Gap(8)).Children(func() {
		ui.Box().Style(s.Padding(0, 4)).Children(func() { caption(title) })
		ui.Column().Style(card, s.Grow(1), s.Padding(8, 0)).Children(func() {
			for _, f := range all {
				ui.Row().Style(s.Gap(12), s.Padding(7, 16), s.Align(s.Center)).Children(func() {
					glyph(f.icon, f.look, 28)
					ui.Text(f.text).Style(normal, s.LineHeight(1.45), s.Grow(1), s.MinWidth(0))
				})
			}
			if end != nil {
				end()
			}
		})
	})
}

// film plays the clip that shikigami fetched. One that is broken is not shown.
func film(path string) {
	data, err := os.ReadFile(path)
	if err != nil {
		return
	}
	d, err := ui.NewGIFDecoder(data)
	if err != nil {
		return
	}
	p, err := ui.NewVideoPlayer(d)
	if err != nil {
		return
	}
	p.SetLoop(true)
	ui.OnCleanup(p.Close)
	ui.Box().Style(s.Height(400), s.Radius(18), s.Overflow(s.Clip), s.NoShrink(true), s.Background(quiet)).Children(func() {
		ui.Video(p).Fit(ui.Contain).Style(s.Width(s.Fill), s.Height(s.Fill))
	})
}

func (m *Model) tries(id string) {
	t := m.T.Tools
	ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
		section(t.Tries, func() {
			for i, q := range ui.Untrack(func() []desk.Try { return m.toolOf(id).Page.Tries }) {
				if i > 0 {
					line()
				}
				ui.Row().Style(row).Children(func() {
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Text(q.Say).Style(strong)
						ui.Text(q.Why).Style(small)
					})
					button(t.Try, icons.Play, plain, func() { m.Do(desk.Action{Do: desk.ToolTry, ID: id, Name: q.Say, Text: strconv.Itoa(i)}) }).Label(t.Try + " " + q.Say).Disabled(m.locked)
				})
			}
		})
		ui.Text(t.TriesSub).Style(small, s.Padding(0, 4))
	})
}

// tried is what the AI was asked to do just now, and what came of it.
func (m *Model) tried(x desk.Tool, y desk.Tried) {
	t := m.T.Tools
	_, deep := toolInk(x)
	ui.Column().Style(s.Radius(18), s.NoShrink(true), s.Overflow(s.Clip), s.Padding(24, 26), s.Gap(18)).Draw(func(p *ui.Painter, r ui.Rect) {
		toolPaint(p, r, x, 18)
		p.Clip(r, 18, func() {
			disc(p, r.X+r.W*.86, r.Y+r.H*.2, r.H*.8, veil(.05))
			disc(p, r.X+r.W*.86, r.Y+r.H*.2, r.H*.52, veil(.06))
		})
	}).Children(func() {
		ui.Row().Style(s.Align(s.Center), s.Gap(10)).Children(func() {
			ui.Text(y.Say).Style(s.FontSize(20), s.FontWeight(s.Semibold), s.LineHeight(1.4), s.TextColor(white), s.Grow(1), s.MinWidth(0))
			ui.Row().Style(s.Height(24), s.Padding(0, 10), s.Gap(5), s.Radius(12), s.Background(veil(.18)), s.Align(s.Center), s.NoShrink(true)).Children(func() {
				if y.State == "done" {
					ui.Icon(icons.Check).Style(s.Width(13), s.Height(13), s.TextColor(white))
				}
				ui.Text(map[string]string{"starts": t.TryStarts, "works": t.TryWorks, "done": t.TryDone, "failed": t.TryFailed}[y.State]).Style(s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(white), s.NoWrap(true))
			})
		})
		if y.State != "failed" {
			ui.Box().Style(s.Background(white), s.Radius(14), s.Padding(18, 20)).Children(func() {
				text, ink := y.Text, s.Hex("#1c1f26")
				if text == "" {
					text, ink = t.TryWait, s.Hex("#667085")
					if y.State == "done" {
						text = t.TryNoText
					}
				}
				ui.Text(text).Style(s.FontSize(14), s.LineHeight(1.6), s.TextColor(ink)).Selectable()
			})
		}
		ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
			if y.Session != "" {
				pillButton(t.GoSee, white, deep, m.press(desk.Open, y.Session, y.Say))
			}
			soft(t.PutAway, m.press(desk.ToolEnd, "", ""))
		})
	})
}

// versus is the tool next to other ways of doing the same.
func versus(x desk.Tool, title string, m *Model) {
	t, c := m.T.Tools, x.Page.Compare
	cell := func(text string, attrs ...s.Attr) {
		ui.Box().Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Padding(11, 14), s.Justify(s.Center)).Children(func() {
			ui.Text(text).Style(append([]s.Attr{normal, s.LineHeight(1.5)}, attrs...)...)
		})
	}
	mine := func(text string, attrs ...s.Attr) {
		ui.Box().Style(s.Grow(1.15), s.Basis(0), s.MinWidth(0), s.Background(accentTint), s.Padding(11, 14), s.Justify(s.Center)).Children(func() {
			ui.Text(text).Style(append([]s.Attr{normal, s.LineHeight(1.5), s.FontWeight(s.Medium)}, attrs...)...)
		})
	}
	ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
		ui.Box().Style(s.Padding(0, 4)).Children(func() { caption(title) })
		ui.Column().Style(card).Children(func() {
			ui.Row().Style(s.Align(s.Stretch)).Children(func() {
				cell("")
				mine(x.ID, s.TextColor(accent))
				for _, o := range c.Others {
					cell(o, s.FontWeight(s.Medium))
				}
			})
			for _, r := range c.Rows {
				line()
				ui.Row().Style(s.Align(s.Stretch)).Children(func() {
					cell(r.Ask, s.TextColor(s.Palette.TextMuted))
					mine(r.Us)
					for i := range c.Others {
						if i < len(r.Them) && r.Them[i] != "" {
							cell(r.Them[i])
						} else {
							cell(t.Uncompared, s.TextColor(s.Palette.TextMuted))
						}
					}
				})
			}
			if c.Instead != "" {
				line()
				ui.Row().Style(row, s.Align(s.Start), s.Background(quiet)).Children(func() {
					glyph(icons.ArrowLeftRight, toneQuiet, 28)
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Text(t.Instead).Style(strong)
						ui.Text(c.Instead).Style(small)
					})
				})
			}
		})
		ui.Row().Style(s.Padding(0, 4), s.Gap(8), s.Align(s.Center)).Children(func() {
			ui.Text(c.Evidence).Style(small, s.Grow(1), s.MinWidth(0))
			if strings.HasPrefix(c.URL, "https://") {
				button(t.Records, icons.ExternalLink, bare, func() { _ = mygo.Shell.OpenExternal(c.URL) })
			}
		})
	})
}

// browser is the user's Chrome with the AI at work in a group of tabs of its own.
func browser(p *ui.Painter, r ui.Rect, k float32, words [6]string) {
	ink, soft, faint, blue := s.Hex("#1f2430"), s.Hex("#6b7384"), s.Hex("#e6e9ef"), s.Hex("#2d63dc")
	text := func(t string, x, y, size float32, w s.Weight, c s.Color) float32 {
		l := p.ShapeText(t, s.Of(s.FontSize(size*k), s.FontWeight(w)), 0)
		p.Text(l, x, y, c)
		return l.Width
	}
	wide := func(t string, size float32, w s.Weight) float32 {
		return p.ShapeText(t, s.Of(s.FontSize(size*k), s.FontWeight(w)), 0).Width
	}
	p.Shadow(r, 12, 0, 14, 34, 0, s.RGBA(8, 18, 50, .34))
	p.Fill(r, white, 12)
	p.FillRadii(ui.Rect{X: r.X, Y: r.Y, W: r.W, H: 38 * k}, [4]float32{12, 12, 0, 0}, s.Hex("#dfe4ed"))
	for i, c := range []string{"#ff5f57", "#febc2e", "#28c840"} {
		disc(p, r.X+(16+float32(i)*16)*k, r.Y+19*k, 5*k, s.Hex(c))
	}
	x := r.X + 72*k
	for _, name := range words[:2] {
		w := wide(name, 11, s.Regular) + 24*k
		p.Fill(ui.Rect{X: x, Y: r.Y + 8*k, W: w, H: 24 * k}, s.RGBA(255, 255, 255, .5), 7*k)
		text(name, x+12*k, r.Y+12*k, 11, s.Regular, soft)
		x += w + 6*k
	}
	start := x + 4*k
	w := wide(words[2], 11, s.Semibold) + 14*k
	p.Fill(ui.Rect{X: start, Y: r.Y + 9*k, W: w, H: 21 * k}, blue, 7*k)
	text(words[2], start+7*k, r.Y+12.5*k, 11, s.Semibold, white)
	x = start + w + 5*k
	w = wide(words[3], 11.5, s.Medium) + 26*k
	p.FillRadii(ui.Rect{X: x, Y: r.Y + 7*k, W: w, H: 31 * k}, [4]float32{8 * k, 8 * k, 0, 0}, white)
	text(words[3], x+13*k, r.Y+13*k, 11.5, s.Medium, ink)
	p.Fill(ui.Rect{X: start, Y: r.Y + 36*k, W: x + w - start, H: 2 * k}, blue, 1)
	p.Fill(ui.Rect{X: r.X + 16*k, Y: r.Y + 48*k, W: r.W - 32*k, H: 24 * k}, s.Hex("#f1f3f7"), 12*k)
	text("weather.example/tokyo", r.X+30*k, r.Y+52*k, 11, s.Regular, soft)

	in, y := r.X+28*k, r.Y+90*k
	text(words[4], in, y, 13, s.Medium, soft)
	text("6° – 11°", in, y+22*k, 34, s.Bold, ink)
	text(words[5], in, y+68*k, 13, s.Regular, ink)
	for i := range 3 {
		p.Fill(ui.Rect{X: in, Y: y + (100+float32(i)*16)*k, W: (250 - float32(i)*46) * k, H: 7 * k}, faint, 4*k)
	}
	pointer(p, r.X+214*k, r.Y+168*k, 22*k)
}

func pointer(p *ui.Painter, x, y, n float32) {
	at := func(a, b float32) (float32, float32) { return x + a*n, y + b*n }
	path := &ui.Path{}
	path.MoveTo(at(0, 0))
	path.LineTo(at(.30, .92))
	path.LineTo(at(.47, .54))
	path.LineTo(at(.86, .40))
	path.Close()
	p.FillPath(path, s.Hex("#17204a"))
	p.StrokePath(path, 1.6, white)
}

// wants offers two tools that are not here yet, once, at the end of the first
// use. Those that get to see passwords or chats are not among them.
func (m *Model) wants() {
	if ui.Untrack(m.snap.Get).Tools == nil {
		return
	}
	if !m.locked.Peek() {
		m.Do(desk.Action{Do: desk.ToolsList})
	}
	some := func() []desk.Tool {
		var out []desk.Tool
		for _, x := range m.box().Items {
			if len(out) < 2 && x.State == desk.ToolNone && x.Group != "more" && !x.Sensitive && !x.Unsupported {
				out = append(out, x)
			}
		}
		return out
	}
	t := m.T.Tools
	ui.Show(func() bool { return len(some()) > 0 }, func() {
		section(t.Want, func() {
			ui.For(some, func(x desk.Tool) string { return x.ID }, func(x desk.Tool) {
				between(func() bool { l := some(); return len(l) == 0 || l[0].ID == x.ID })
				ui.Row().Style(row).Children(func() {
					tile(x, 36)
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						ui.Text(x.Title).Style(strong)
						ui.Text(x.Line).Style(small)
					})
					button(t.Look, nil, plain, func() { m.Go(pageTools); m.showTool(x.ID) }).Label(t.Look + " " + x.Title)
				})
			})
		})
	})
}
