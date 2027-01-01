package view

import (
	"cmp"
	"fmt"
	"math"
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// The map of the memory: one thing in the middle, around it what belongs to
// it, and further out, fainter, what that brings to mind.

const (
	paneWide = 300
	labelPt  = 11.5
)

var (
	spotInks = map[string]tone{
		"matter":    {s.Palette.Text, s.LightDark(s.Hex("#ffffff"), s.Hex("#2a2c32"))},
		"word":      {roomInk, s.LightDark(s.Hex("#eee8fa"), s.Hex("#392f55"))},
		"project":   {s.LightDark(s.Hex("#1c7a68"), s.Hex("#7fd6c2")), s.LightDark(s.Hex("#dcf2ec"), s.Hex("#1f3f3a"))},
		"date":      {amber, s.LightDark(s.Hex("#fbf0df"), s.Hex("#423520"))},
		"note":      {green, s.LightDark(s.Hex("#e2f3ea"), s.Hex("#213c30"))},
		"session":   {gray, s.LightDark(s.Hex("#eceef1"), s.Hex("#34373e"))},
		"chat":      {accent, s.LightDark(s.Hex("#e5ebfb"), s.Hex("#2a3354"))},
		"recording": {red, redTint},
	}
	spotIcons = map[string]*ui.SVG{"matter": icons.CircleCheck, "word": icons.Tag, "project": icons.Blocks, "date": icons.CalendarDays, "note": icons.BookOpen, "session": icons.SquareTerminal, "chat": icons.MessagesSquare, "recording": icons.Mic}
	softInk   = s.LightDark(s.Hex("#6b7484"), s.Hex("#9aa1ad"))
	webInk    = s.LightDark(s.Hex("#b9c0cc"), s.Hex("#5b616c"))
	webFaint  = s.LightDark(s.Hex("#dde1e8"), s.Hex("#3b3f47"))
)

func spotKey(x desk.Mote) string { return x.Kind + "\n" + x.Ref }

// spotSize is how much room something takes in a ring, 0 for the middle.
func spotSize(x desk.Mote, ring int) (w, h float32) {
	points := []float32{15, 12.5, 12}[ring]
	w = wideAt(x.Name, points)
	switch {
	case x.Kind == "person":
		d := faceIn[ring]
		w, h = min(max(w, d)+8, 150), d+22
	case ring == 0:
		w, h = min(w+60, 280), 46
	case x.Kind == "matter":
		w, h = min(w+28, 184), 32
	case x.Kind == "word":
		w, h = min(w+28, 170), 28
	default:
		w, h = min(w+52, 190), 28
	}
	if ring > 0 && x.Kind != "person" { // the mark of its kind
		switch x.Kind {
		case "matter":
			w, h = min(wideAt(x.Name, points)+60, 216), 34
			if running(x) && x.Waits != "" {
				h = 46
			}
		case "word":
			w, h = min(wideAt(x.Name, points)+52, 190), 28
		}
	}
	even := func(n float32) float32 { return float32(math.Ceil(float64(n)/2) * 2) }
	return even(w), even(h)
}

var faceIn = [3]float32{64, 40, 30}

// berth is where the middle of something is, and its size.
type berth struct{ x, y, w, h float32 }

func (a berth) box(gap float32) box {
	return box{a.x - a.w/2 - gap, a.y - a.h/2 - gap, a.x + a.w/2 + gap, a.y + a.h/2 + gap}
}

// clearOf is how far everything stays from the middle, beside it and above it.
func clearOf(width float32) (x, y float32) {
	f := min(1, width/720)
	return 72 * f, 52 * f
}

// berths places the middle, the first ring and the second one, none over another.
func berths(a desk.Around, width, height float32) []berth {
	cx, cy, n := width/2, height/2+8, len(a.Near)
	all := make([]berth, 0, 1+n+len(a.Far))
	add := func(x desk.Mote, ring int, angle float64, f float32) {
		w, h := spotSize(x, ring)
		all = append(all, berth{cx + float32(math.Cos(angle))*width/2*f, cy + float32(math.Sin(angle))*height/2*f, w, h})
	}
	add(*a.Centre, 0, 0, 0)
	kids := map[int][]int{}
	for j, x := range a.Far {
		kids[x.Of[0].I] = append(kids[x.Of[0].I], j)
	}
	// What brings more to mind gets more of the round.
	at, span, total := make([]float64, n), make([]float64, n), 0.
	for i := range a.Near {
		span[i] = 1 + .12*float64(len(kids[i]))
		total += span[i]
	}
	from := -math.Pi / 2
	for i, x := range a.Near {
		span[i] *= 2 * math.Pi / total
		at[i] = from + span[i]/2
		from += span[i]
		f := .50 - .06*x.Close
		if len(a.Far) == 0 {
			f += .08
		}
		if n <= 3 {
			f *= .72
		}
		add(x, 1, at[i], f)
	}
	for j, x := range a.Far {
		of := x.Of[0].I
		k := kids[of]
		angle := at[of] + (float64(slices.Index(k, j))-float64(len(k)-1)/2)*min(span[of]/float64(len(k)), .6)
		if len(x.Of) > 1 {
			b := at[x.Of[1].I]
			angle = math.Atan2(math.Sin(at[of])+math.Sin(b), math.Cos(at[of])+math.Cos(b))
		}
		f := float32(.88)
		if n <= 3 {
			f = .74
		}
		add(x, 2, angle, f)
	}
	for range 400 {
		moved := false
		for i := range all {
			for j := i + 1; j < len(all); j++ {
				a, b := &all[i], &all[j]
				dx, dy := b.x-a.x, b.y-a.y
				gx, gy := float32(14), float32(12)
				if i == 0 { // from edge to edge, so that the line can be seen
					gx, gy = clearOf(width)
				}
				ox, oy := (a.w+b.w)/2+gx-max(dx, -dx), (a.h+b.h)/2+gy-max(dy, -dy)
				if ox <= .5 || oy <= .5 {
					continue
				}
				moved = true
				share := float32(.5)
				if i == 0 { // the middle stays
					share = 0
				}
				if oy <= ox {
					by := float32(math.Copysign(float64(oy)*.6, float64(dy)))
					a.y, b.y = a.y-by*share, b.y+by*(1-share)
				} else {
					by := float32(math.Copysign(float64(ox)*.6, float64(dx)))
					a.x, b.x = a.x-by*share, b.x+by*(1-share)
				}
			}
		}
		for i := range all[1:] {
			a := &all[i+1]
			a.x = min(max(a.x, a.w/2+14), width-a.w/2-14)
			a.y = min(max(a.y, a.h/2+50), height-a.h/2-50)
		}
		if !moved {
			break
		}
	}
	for i := range all { // on whole points, or the text is blurred
		all[i].x, all[i].y = float32(math.Round(float64(all[i].x))), float32(math.Round(float64(all[i].y)))
	}
	return all
}

// fitting leaves out some of the outer ring where the map is too small for it,
// so that nothing stands on anything else.
func fitting(a desk.Around, width, height float32) (desk.Around, []berth) {
	a.Far = a.Far[:min(len(a.Far), max(3, int(width*height/46000)))]
	for {
		all := berths(a, width, height)
		switch {
		case !tight(all, width):
			return a, all
		case len(a.Far) > 0:
			a.Far = a.Far[:len(a.Far)-1]
		case len(a.Near) > 4: // the list beside the map still has it; what runs stays
			i := len(a.Near) - 1
			for i > 0 && running(a.Near[i]) {
				i--
			}
			a.Near = slices.Delete(slices.Clone(a.Near), i, i+1)
		default:
			return a, all
		}
	}
}

func tight(all []berth, width float32) bool {
	gx, gy := clearOf(width)
	for i, x := range all {
		if dx, dy := x.x-all[0].x, x.y-all[0].y; i > 0 && max(dx, -dx)-(x.w+all[0].w)/2 < gx-3 && max(dy, -dy)-(x.h+all[0].h)/2 < gy-3 {
			return true
		}
		for _, y := range all[i+1:] {
			if x.box(1).hits(y.box(1), 0) {
				return true
			}
		}
	}
	return false
}

// strand is a line between two things, by their places in the list of berths.
type strand struct {
	from, to int
	bend     float32
	thick    float32
	tie      desk.Bond
}

// along is a point of a line, t from 0 to 1.
func along(a, b berth, bend, t float32) (x, y float32) {
	mx, my := (a.x+b.x)/2-(b.y-a.y)*bend, (a.y+b.y)/2+(b.x-a.x)*bend
	u := 1 - t
	return u*u*a.x + 2*u*t*mx + t*t*b.x, u*u*a.y + 2*u*t*my + t*t*b.y
}

// strands are the lines, each bent so that it runs behind as little as can be:
// a line behind something looks as if it belonged to it.
func strands(a desk.Around, all []berth) (out []strand) {
	add := func(from, to int, thick float32, tie desk.Bond) {
		best, least := float32(0), math.MaxInt
		for _, bend := range []float32{.09, -.09, .02, .2, -.2, .32, -.32, .46, -.46, .62, -.62} {
			n := 0
			for i, x := range all {
				if i == from || i == to {
					continue
				}
				for t := float32(.04); t < 1; t += .03 {
					if px, py := along(all[from], all[to], bend, t); x.box(3).hits(box{px, py, px, py}, 0) {
						n++
					}
				}
			}
			if n < least {
				best, least = bend, n
			}
		}
		out = append(out, strand{from, to, best, thick, tie})
	}
	for i, x := range a.Near {
		add(0, 1+i, 1+x.Close*1.8, x.Tie)
	}
	for j, x := range a.Far {
		for _, tie := range x.Of {
			add(1+tie.I, 1+len(a.Near)+j, 1, tie)
		}
	}
	return out
}

// reasonAt finds a place for the reason of a line: on it if it can be, and clear
// of everything that has a name.
func reasonAt(l strand, all []berth, w, h, width, height float32) (x, y float32) {
	mx, my := along(all[l.from], all[l.to], l.bend, .55)
	least := float32(math.MaxFloat32)
	for py := h/2 + 46; py <= height-h/2-46; py += 6 {
		for px := w/2 + 8; px <= width-w/2-8; px += 8 {
			far := float32(math.Hypot(float64(px-mx), float64(py-my)))
			if far >= least {
				continue
			}
			mine, over := (berth{px, py, w, h}).box(3), float32(0)
			for _, s := range all {
				o := s.box(0)
				over += max(0, min(mine.x1, o.x1)-max(mine.x0, o.x0)) * max(0, min(mine.y1, o.y1)-max(mine.y0, o.y0))
			}
			if cost := far + over*10; cost < least {
				least, x, y = cost, px, py
			}
		}
	}
	return x, y
}

// because says why two things are linked, and when that was last so.
func (m *Model) because(b desk.Bond) string {
	t := m.T.Memory
	why := t.Why[b.Why]
	if b.Why == "together" {
		why = t.Together(b.N)
	}
	return dotted(why, m.ago(b.At.Time)())
}

// stop is one step of the way over the map; without a kind it is where it opens.
type stop struct{ Kind, Ref, Name string }

// asList tells whether the memory shows as a list: the user chose so, it is
// about one person, or shikigami is too old to know the map.
func (m *Model) asList() bool {
	x := m.memo.Get()
	return m.root().MemoryList.Get() == 1 || x.Who != "" || x.Read && x.Map.Centre == nil
}

// mapOrList is the choice between the two, where there is one. It stays while
// the list is about somebody: the map then has them in the middle.
func (m *Model) mapOrList() {
	v := m.root().MemoryList
	ui.Show(func() bool { x := m.memo.Get(); return x.Map.Centre != nil || x.Who != "" && v.Get() == 1 }, func() {
		ui.Segmented(v, m.T.Net.AsMap, m.T.Net.AsList).Label(m.T.Memory.Title).OnChange(func() {
			m.root().KeepMemoryList(v.Peek() == 1)
			if x := m.memo.Peek(); x.Who != "" && v.Peek() == 0 {
				m.memoAsk.Set("")
				m.memo.Set(memoed{Way: []stop{{"person", x.Who, x.Name}}})
				m.readMemory()
			}
		})
	})
}

// fromStart shows the memory as it opens, from wherever one got to in it.
func (m *Model) fromStart() {
	m.memoAsk.Set("")
	m.only.Set(0)
	m.memo.Set(memoed{})
	m.readMemory()
}

// stepTo brings something to the middle. Where the way came from is one step back.
func (m *Model) stepTo(x stop) {
	way := m.memo.Peek().Way
	n := len(way)
	switch {
	case n > 0 && way[n-1].Kind == x.Kind && way[n-1].Ref == x.Ref:
		return
	case n == 1 && x.Kind == "" || n > 1 && way[n-2].Kind == x.Kind && way[n-2].Ref == x.Ref:
		way = way[:n-1]
	default:
		way = append(slices.Clone(way), x)
	}
	m.along(way)
}

func (m *Model) mindMap(ask func()) {
	t := m.T.Memory
	now := func() desk.Around { return m.memo.Get().Map }
	first := func() { // Return: what fits best goes to the middle
		x := m.memo.Peek()
		if len(x.Hits) > 0 && x.Found == trimmed(m.memoAsk) {
			h := x.Hits[0]
			m.recalled(func(x *memoed) { x.Landed = x.Found })
			m.stepTo(stop{h.Kind, h.Ref, h.Title})
			return
		}
		m.recalled(func(x *memoed) { x.Hurry = trimmed(m.memoAsk) })
	}
	ui.Watch(func() string { return m.memo.Get().Found }, func(q, _ string) { // it was not found yet when Return came
		if q != "" && m.memo.Peek().Hurry == q {
			m.recalled(func(x *memoed) { x.Hurry = "" })
			if len(m.memo.Peek().Hits) > 0 {
				first()
			}
		}
	})
	top := ui.Row().DragWindow().Style(s.Height(barHeight), s.NoShrink(true), s.Gap(12), s.Align(s.Center), besideButtons(24, 20, func() float32 { return 0 }))
	top.Children(func() {
		m.backButton(nil)
		ui.Text(t.Title).Style(heading, s.NoWrap(true))
		ui.SearchField(m.memoAsk).Placeholder(t.Mention).OnSubmit(first).Label(t.Title).Style(s.Height(32), s.Grow(1), s.MinWidth(0), s.MaxWidth(460), s.Margin(0, 0, 0, 12))
		ui.Spacer()
		m.mapOrList()
	})
	ui.Column().Style(s.Padding(0, 24), s.NoShrink(true)).Children(func() { m.noReport() })
	more := ui.NewSignal(false)
	ui.Watch(func() int { return len(m.memo.Get().Way) }, func(int, int) { more.Set(false) })
	beside := func() string {
		x := m.memo.Get()
		switch {
		case x.Map.Centre == nil:
			return ""
		case trimmed(m.memoAsk) != "" && x.Landed != trimmed(m.memoAsk):
			return "found"
		case more.Get():
			return "more"
		case x.Map.Centre.Ref != "":
			return "one" + spotKey(*x.Map.Centre)
		case x.List.Pair != nil:
			return "pair" + x.List.Pair.ID
		}
		return ""
	}
	none := func() bool { x := now(); return x.Centre != nil && x.Centre.Ref == "" && len(x.Near) == 0 }
	page := ui.Column().Style(s.Grow(1), s.MinHeight(0), s.Background(paper), s.BorderWidth(1, 0, 0, 0), s.BorderColor(hairline))
	size := page.Size()
	page.Children(func() {
		// A narrow window has the words below the map.
		ui.DynamicOn(func() bool { return size.Get().Width >= 760 }, func(wide bool) {
			ui.Box().Style(s.Direction(map[bool]s.Axis{true: s.Horizontal, false: s.Vertical}[wide]), s.Grow(1), s.MinHeight(0), s.Align(s.Stretch)).Children(func() {
				area := ui.Box().Style(s.Position(s.Relative), s.Grow(1), s.MinWidth(0), s.MinHeight(0), s.Overflow(s.Clip))
				room := area.Size()
				area.Children(func() {
					type shown struct {
						w, h float32
						on   bool
					}
					ui.DynamicOn(func() shown { z := room.Get(); return shown{z.Width, z.Height, now().Centre != nil} }, func(z shown) {
						if z.w > 0 && z.on {
							m.drawAround(z.w, z.h, more)
						}
					})
				})
				ui.DynamicOn(beside, func(what string) {
					if what == "" {
						return
					}
					side := ui.ScrollView().Style(s.NoShrink(true), s.Background(pane), s.BorderColor(hairline))
					if wide {
						side.Style(s.Width(paneWide), s.BorderWidth(0, 0, 0, 1))
					} else {
						side.Style(s.Height(s.Percent(42)), s.BorderWidth(1, 0, 0, 0))
					}
					side.Children(func() {
						ui.Column().Style(s.Padding(18), s.Gap(16)).Children(func() {
							switch {
							case what == "found":
								m.lookedUp(ask, true)
							case what == "more":
								m.beyond(more)
							case what[:3] == "one":
								m.aboutSpot()
							default:
								m.alike(*ui.Untrack(m.memo.Get).List.Pair)
							}
						})
					})
				})
			})
		})
		// Somebody new starts the notes here.
		ui.Show(func() bool { return none() && m.fits(partNotes) }, func() {
			ui.ScrollView().Style(s.MaxHeight(s.Percent(50)), s.NoShrink(true)).Children(func() {
				ui.Column().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Padding(0, 24, 24, 24)).Children(m.notes)
			})
		})
	})
}

// drawAround is the map itself. What stays from one step to the next moves
// there, and what is new comes out of what it belongs to.
func (m *Model) drawAround(width, height float32, more *ui.Signal[bool]) {
	t := m.T.Memory
	type placed struct {
		spot desk.Mote
		ring int
		x, y *ui.Animated // the top left
		w, h float32
	}
	type drawing struct {
		of     desk.Around
		all    []*placed
		berths []berth
		lines  []strand
	}
	kept := map[string]*placed{}
	// What moves is made once, here: made while the map changes, it would stop
	// with the next change, and whatever stays would never get to its new place.
	type pair struct{ x, y *ui.Animated }
	var pairs [2 * 32]pair
	for i := range pairs {
		pairs[i] = pair{ui.NewAnimated(0, ui.Smooth), ui.NewAnimated(0, ui.Smooth)}
	}
	lay := func(a desk.Around) *drawing {
		if a.Centre.Ref == "" { // where it opens
			c := *a.Centre
			c.Name = t.Recent
			if c.N == 0 {
				c.Name = t.Yours
			}
			a.Centre = &c
		}
		d := &drawing{}
		d.of, d.berths = fitting(a, width, height)
		a = d.of
		d.lines = strands(a, d.berths)
		came, before := map[string]*placed{}, len(kept) > 0
		free := slices.DeleteFunc(slices.Clone(pairs[:]), func(p pair) bool {
			for _, x := range kept {
				if x.x == p.x {
					return true
				}
			}
			return false
		})
		put := func(x desk.Mote, ring, from int) {
			at := d.berths[len(d.all)]
			p := &placed{spot: x, ring: ring, w: at.w, h: at.h}
			if had := kept[spotKey(x)]; had != nil {
				p.x, p.y = had.x, had.y
			} else {
				ox, oy := at.x-at.w/2, at.y-at.h/2
				if before && ring > 0 {
					o := d.all[from]
					ox, oy = o.x.Peek()+(o.w-at.w)/2, o.y.Peek()+(o.h-at.h)/2
				}
				p.x, p.y, free = free[0].x, free[0].y, free[1:]
				p.x.Jump(ox)
				p.y.Jump(oy)
			}
			p.x.Set(at.x - at.w/2)
			p.y.Set(at.y - at.h/2)
			came[spotKey(x)] = p
			d.all = append(d.all, p)
		}
		put(*a.Centre, 0, 0)
		for _, x := range a.Near {
			put(x, 1, 0)
		}
		for _, x := range a.Far {
			put(x, 2, 1+x.Of[0].I)
		}
		kept = came
		return d
	}
	get := m.shownMap
	now := ui.NewSignalFunc(lay(ui.Untrack(get)), func(a, b *drawing) bool { return a == b })
	over := ui.NewSignal("")
	ui.Watch(func() string { return fmt.Sprint(m.memo.Get().Turn, m.only.Get()) }, func(string, string) {
		if a := ui.Untrack(get); a.Centre != nil {
			over.Set("")
			now.Set(lay(a))
		}
	})
	hot := func(d *drawing, l strand, id string) bool { return spotKey(d.all[l.to].spot) == id }
	// reason is why something is linked, and where to write it. Where there is no
	// room near its line, the tip of the thing has it.
	reason := func(id string) (text string, at berth, near bool) {
		d := now.Peek()
		for _, l := range d.lines {
			if !hot(d, l, id) || l.tie.Why == "recent" {
				continue
			}
			text = ui.Untrack(func() string { return m.because(l.tie) })
			at = berth{w: min(wideAt(text, labelPt)+22, 280), h: 24}
			at.x, at.y = reasonAt(l, d.berths, at.w, at.h, width, height)
			mx, my := along(d.berths[l.from], d.berths[l.to], l.bend, .55)
			return text, at, math.Hypot(float64(at.x-mx), float64(at.y-my)) < 110
		}
		return "", at, false
	}
	ground := ui.Box().Style(s.Position(s.Absolute), s.Left(0), s.Top(0), s.Width(s.Fill), s.Height(s.Fill))
	ground.Draw(func(p *ui.Painter, r ui.Rect) {
		d, id := now.Peek(), over.Peek()
		p.FillRadialGradient(r, ui.RadialGradient{Stops: []ui.GradientStop{{Color: circleGround[desk.Work], At: 0}, {Color: paper, At: 1}}}, 0)
		at := func(i int) berth {
			x := d.all[i]
			return berth{r.X + x.x.Peek() + x.w/2, r.Y + x.y.Peek() + x.h/2, x.w, x.h}
		}
		for _, last := range []bool{false, true} { // those of what is pointed at lie on top
			for _, l := range d.lines {
				on := hot(d, l, id)
				if on != last {
					continue
				}
				a, b := at(l.from), at(l.to)
				ink, thick := s.Color(webInk), l.thick
				if l.from > 0 {
					ink = webFaint
				}
				if on {
					ink, thick = accent, max(thick, 2.2)
				}
				p.StrokePath((&ui.Path{}).MoveTo(a.x, a.y).QuadTo((a.x+b.x)/2-(b.y-a.y)*l.bend, (a.y+b.y)/2+(b.x-a.x)*l.bend, b.x, b.y), thick, ink)
			}
		}
	})
	ui.Effect(func() { // the lines go along with what they hold
		over.Get()
		for _, x := range now.Get().all {
			x.x.Get()
			x.y.Get()
		}
		ground.Repaint()
	})
	ui.For(func() []*placed { return now.Get().all }, func(p *placed) string { return fmt.Sprint(spotKey(p.spot), p.ring, p.spot.Name, p.w) }, func(p *placed) {
		m.drawSpot(p.spot, p.ring, p.w, p.h, ui.AnimatedPose{X: p.x, Y: p.y}, over, func() string {
			now.Get()
			if text, _, near := reason(spotKey(p.spot)); !near {
				return text
			}
			return ""
		})
	})
	ui.DynamicOn(over.Get, func(id string) {
		text, at, near := reason(id)
		if text == "" || !near {
			return
		}
		ui.Row().Style(s.Position(s.Absolute), s.Left(float32(int(at.x-at.w/2))), s.Top(float32(int(at.y-at.h/2))), s.Width(at.w), s.Height(at.h), s.Radius(12), s.Background(accent), s.Align(s.Center), s.Justify(s.Center), s.Padding(0, 8)).Children(func() {
			ui.Text(text).Style(s.FontSize(labelPt), s.FontWeight(s.Medium), s.TextColor(s.LightDark(s.Hex("#ffffff"), s.Hex("#16181c"))), oneLine)
		})
	})
	m.way(width)
	m.sieve(width)
	ui.Show(func() bool { return get().More > 0 }, func() {
		ui.Row().Style(s.Position(s.Absolute), s.Left(0), s.Width(s.Fill), s.Bottom(12), s.Justify(s.Center)).Children(func() {
			ui.ButtonBase().Label(func() string { return t.More(get().More) }).OnClick(func() { more.Set(!more.Peek()) }).Style(s.Height(30), s.Padding(0, 14), s.Radius(15), s.Background(quiet), s.Hover(s.Background(quietOver)), s.Align(s.Center)).Children(func() {
				ui.Text(func() string { return t.More(get().More) }).Style(s.FontSize(12.5), s.FontWeight(s.Medium), s.TextColor(s.Palette.TextMuted), s.NoWrap(true))
			})
		})
	})
	// Few things say why there are not more.
	ui.DynamicOn(func() string {
		a := get()
		switch {
		case a.Centre == nil:
		case len(a.Near) == 0 && a.Centre.Ref == "":
			return t.Empty
		case len(a.Near) == 0:
			return t.Alone[a.Centre.Kind]
		case a.Centre.Ref == "" && len(a.Near) <= 3 && a.More == 0:
			return t.Grows
		}
		return ""
	}, func(text string) {
		if text == "" {
			return
		}
		top := height/2 + 52
		if len(ui.Untrack(get).Near) > 0 {
			top = height - 58
		}
		ui.Row().Style(s.Position(s.Absolute), s.Left(0), s.Width(s.Fill), s.Top(top), s.Justify(s.Center), s.Padding(0, 24)).Children(func() {
			ui.Text(text).Style(small, s.TextAlign(s.Center), s.MaxWidth(540))
		})
	})
}

// way is how one got here, each step of it a way back.
func (m *Model) way(width float32) {
	t := m.T.Memory
	ui.DynamicOn(func() string { return fmt.Sprint(m.memo.Get().Way) }, func(string) {
		way := ui.Untrack(m.memo.Get).Way
		if len(way) == 0 {
			return
		}
		const last = 3
		ui.Row().Style(s.Position(s.Absolute), s.Left(12), s.Top(10), s.Right(m.sieveWide(width)+20), s.Gap(2), s.Align(s.Center)).Children(func() {
			step := func(name, label string, to int) {
				if to == len(way) {
					ui.Text(name).Style(s.FontSize(12.5), s.FontWeight(s.Semibold), s.Padding(3, 6), s.MinWidth(0), oneLine)
					return
				}
				b := ui.ButtonBase().Label(label).OnClick(func() { m.along(way[:to]) }).Style(s.Padding(3, 6), s.Radius(6), s.MinWidth(0), s.MaxWidth(170), s.Hover(s.Background(quiet)))
				b.Children(func() {
					ui.Text(name).Style(s.FontSize(12.5), oneLine, s.TextColor(s.Palette.TextMuted))
				})
			}
			next := func() {
				ui.Icon(icons.ChevronRight).Style(s.Width(12), s.Height(12), s.NoShrink(true), s.TextColor(s.Palette.TextMuted))
			}
			step(t.Recent, t.Recent, 0)
			from := max(0, len(way)-last)
			if from > 0 {
				next()
				step("…", way[from-1].Name, from)
			}
			for i, x := range way[from:] {
				next()
				step(x.Name, x.Name, from+i+1)
			}
		})
	})
}

func (m *Model) drawSpot(x desk.Mote, ring int, w, h float32, at ui.AnimatedPose, over *ui.Signal[string], why func() string) {
	t, id := m.T.Memory, spotKey(x)
	name := x.Name
	b := ui.ButtonBase().Label(name).Style(s.Position(s.Absolute), s.Left(0), s.Top(0), s.Width(w), s.Height(h), ui.LivePose(at), s.Align(s.Center), s.Justify(s.Center))
	if ring > 0 {
		b.OnClick(func() { m.stepTo(stop{x.Kind, x.Ref, x.Name}) })
		b.OnHover(func(in bool) {
			if in {
				over.Set(id)
			} else if over.Peek() == id {
				over.Set("")
			}
		})
		// A name may be cut, and a mark alone does not say what it is.
		b.Tooltip(func() string {
			if over.Get() != id {
				return dotted(t.Kind[x.Kind], name)
			}
			if from := m.whence(x.Origins); from != "" {
				return dotted(t.Kind[x.Kind], name, why()) + "\n" + from
			}
			return dotted(t.Kind[x.Kind], name, why())
		})
	}
	if x.Kind == "person" {
		d := faceIn[ring]
		b.Style(s.Direction(s.Vertical), s.Gap(3)).Children(func() {
			ui.Box().Style(s.Radius(d/2+2), s.Padding(2), s.Background(paper)).Children(func() { m.portrait(x.ID, name, false, d) })
			ui.Text(name).Style(s.FontSize(12), s.LineHeight(1.2), s.Background(paper), s.Radius(6), s.Padding(0, 3), s.When(ring < 2, s.FontWeight(s.Semibold)), s.When(ring == 2, s.TextColor(softInk)), oneLine, s.MaxWidth(w))
		})
		return
	}
	look, icon := spotInks[x.Kind], spotIcons[x.Kind]
	if x.Ref == "" {
		icon = icons.Brain
	}
	ink, fill, points, weight := look.ink, look.tint, float32(12.5), s.Weight(s.Medium)
	switch {
	case ring == 0 && x.Kind == "matter":
		points, weight, ink, fill = 15, s.Semibold, s.Hex("#ffffff"), s.LightDark(s.Hex("#3157d5"), s.Hex("#4c6fe8"))
	case ring == 0:
		points, weight, ink, fill = 15, s.Semibold, s.LightDark(s.Hex("#ffffff"), s.Hex("#16181c")), look.ink
	case ring == 2:
		points, weight = 12, 400
		if x.Kind == "matter" {
			ink = softInk
		}
	}
	if ring > 0 && x.Kind == "matter" {
		m.markedSpot(b, x, ring, h)
		return
	}
	b.Style(s.Direction(s.Horizontal), s.Gap(6), s.Padding(0, 12), s.Radius(h/2), s.Background(fill))
	if x.Kind == "matter" && ring > 0 {
		b.Style(s.Radius(9), s.BorderWidth(1), s.BorderColor(s.LightDark(s.Hex("#d5dae2"), s.Hex("#454952"))))
		if ring == 1 {
			b.Style(s.Shadow(s.BoxShadow{Y: 1, Blur: 3, Color: s.RGBA(15, 23, 42, 0.07)}))
		}
	}
	b.Children(func() {
		if icon != nil {
			z := float32(14)
			if ring == 0 {
				z = 18
			}
			ui.Icon(icon).Style(s.Width(z), s.Height(z), s.TextColor(ink), s.NoShrink(true))
		}
		ui.Text(name).Style(s.FontSize(points), s.FontWeight(weight), s.TextColor(ink), oneLine, s.MinWidth(0))
	})
}

// moteRow is one of those around the middle, with the reason.
func (m *Model) moteRow(x desk.Mote) {
	ui.ButtonBase().Label(x.Name).OnClick(func() { m.stepTo(stop{x.Kind, x.Ref, x.Name}) }).Style(s.Direction(s.Horizontal), s.Width(s.Fill), s.Gap(10), s.Align(s.Center), s.Padding(8, 12), s.Hover(s.Background(quiet))).Children(func() {
		if x.Kind == "person" {
			m.portrait(x.ID, x.Name, false, 24)
		} else {
			icon, look := markOf(x)
			glyph(icon, look, 24)
		}
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(x.Name).Style(strong, oneLine, s.When(over(x), s.FontWeight(400), s.TextColor(softInk)))
			ui.Text(func() string { return dotted(m.T.Memory.Kind[x.Kind], m.because(x.Tie)) }).Style(s.FontSize(labelPt), s.LineHeight(1.4), s.TextColor(s.Palette.TextMuted), oneLine).TooltipTruncated()
			if !slices.ContainsFunc(x.Origins, func(o desk.Whence) bool { return o.Kind == x.Kind }) { // a chat comes from itself
				m.originLine(x.Origins)
			}
		})
	})
}

func (m *Model) moteRows(title string, list func() []desk.Mote) {
	ui.Show(func() bool { return len(list()) > 0 }, func() {
		section(title, func() {
			ui.For(list, func(x desk.Mote) string { return fmt.Sprint(spotKey(x), x.Name, x.Tie, originKey(x.Origins)) }, func(x desk.Mote) {
				between(func() bool { l := list(); return len(l) == 0 || spotKey(l[0]) == spotKey(x) })
				m.moteRow(x)
			})
		})
	})
}

// beyond are those that the map has no room for.
func (m *Model) beyond(more *ui.Signal[bool]) {
	t := m.T.Memory
	ui.Row().Style(s.Align(s.Center)).Children(func() {
		ui.Text(func() string { return t.More(m.shownMap().More) }).Style(heading, s.Grow(1))
		iconButton(icons.X, m.T.Notes.Close, func() { more.Set(false) })
	})
	m.moteRows(t.Rest, func() []desk.Mote { return m.shownMap().Rest })
}

// aboutSpot is what there is to say of the thing in the middle, and the ways
// from there to where it comes from.
func (m *Model) aboutSpot() {
	t := m.T.Memory
	now := func() desk.Mote {
		if c := m.memo.Get().Map.Centre; c != nil {
			return *c
		}
		return desk.Mote{}
	}
	x := ui.Untrack(now)
	word := x.Kind == "word" || x.Kind == "project"
	naming, name := ui.NewSignal(false), ui.NewSignal("")
	ui.Column().Style(s.Gap(10)).Children(func() {
		ui.Row().Style(s.Gap(8), s.Wrap(true)).Children(func() {
			pill(t.Kind[x.Kind], toneAccent)
			ui.DynamicOn(func() string { return now().State + "\n" + now().Waits }, func(string) {
				switch x := ui.Untrack(now); {
				case x.State == "done":
					pill(t.Done, toneGood)
				case x.Waits != "":
					pill(m.waitsFor(x.Waits), toneWait)
				case x.State != "":
					pill(t.Going, toneQuiet)
				}
			})
		})
		ui.Text(func() string { return now().Name }).Style(s.FontSize(17), s.FontWeight(s.Semibold), s.LineHeight(1.35)).Selectable()
		about := func() string {
			x := now()
			if !word {
				return x.Line
			}
			line := t.In(x.N, m.ago(x.At.Time)())
			if len(x.With) > 0 {
				line += m.T.Space + t.Often(x.With)
			}
			return line
		}
		ui.Show(func() bool { return about() != "" }, func() { ui.Text(about).Style(normal).Selectable() })
		ui.DynamicOn(naming.Get, func(on bool) {
			if on {
				save := func() {
					naming.Set(false)
					if to := trimmed(name); to != "" && to != x.Name {
						m.Do(desk.Action{Do: desk.NameWord, ID: x.Ref, Text: to, Name: to})
					}
				}
				ui.TextInput(name).Placeholder(t.NewName).OnSubmit(save).Label(t.NewName).Style(s.Height(32))
				ui.Text(t.NameWordSub).Style(small)
				ui.Row().Style(s.Gap(8)).Children(func() {
					button(t.Save, nil, primary, save).Disabled(m.locked)
					button(m.T.Cancel, nil, plain, func() { naming.Set(false) })
				})
				return
			}
			ui.Row().Style(s.Gap(8), s.Wrap(true)).Children(func() {
				switch {
				case x.Kind == "matter":
					button(t.Story, nil, plain, func() { m.openThing(x.Ref) })
				case word:
					button(t.NameWord, nil, plain, func() { name.Set(ui.Untrack(now).Name); naming.Set(true) }).Disabled(m.locked)
					button(t.DropWord, nil, plain, func() { m.Do(desk.Action{Do: desk.DropWord, ID: x.Ref, Name: x.Name}) }).Disabled(m.locked)
				case x.Kind == "chat":
					if app, id, ok := strings.Cut(x.Ref, ":"); ok && m.chatOpens(desk.App(app)) {
						button(m.T.OpenChat[desk.App(app)], icons.ExternalLink, plain, func() { m.Do(desk.Action{Do: desk.OpenChat, ID: id, App: desk.App(app), Name: x.Name}) })
					}
				case x.Kind == "note":
					button(t.CopyPath, icons.Copy, plain, func() { m.openHit(desk.Hit{Kind: x.Kind, Ref: x.ID, Title: x.Name}) })
				case x.ID != "":
					button(m.T.Open, nil, plain, func() { m.openHit(desk.Hit{Kind: x.Kind, Ref: x.ID, Title: x.Name}) }).Label(m.T.Open + " " + x.Name)
				}
			})
		})
	})
	m.cameFrom(func() []desk.Whence { return now().Origins })
	m.nameless(t.AlsoCalled, t.PartWord, func() []desk.Term { return now().Also })
	m.moteRows(t.Linked, func() []desk.Mote { return runningFirst(m.shownMap().Near) })
	// What else fits, after a search went to the best of it.
	m.landed()
}

func (m *Model) landed() {
	t := m.T.Memory
	list := func() (out []desk.Hit) {
		x := m.memo.Get()
		if x.Landed == "" || x.Landed != x.Found || x.Map.Centre == nil {
			return nil
		}
		for _, h := range x.Hits {
			if h.Kind != x.Map.Centre.Kind || h.Ref != cmp.Or(x.Map.Centre.ID, x.Map.Centre.Ref) {
				out = append(out, h)
			}
		}
		return out[:min(len(out), 5)]
	}
	ui.Show(func() bool { return len(list()) > 0 }, func() {
		section(t.FoundToo, func() {
			ui.For(list, func(h desk.Hit) string { return h.Kind + h.Ref + h.Title }, func(h desk.Hit) {
				between(func() bool { l := list(); return len(l) == 0 || l[0].Kind+l[0].Ref == h.Kind+h.Ref })
				m.hitRow(h, true)
			})
		})
	})
}

// nameless are words that are not used any more, each with the way back.
func (m *Model) nameless(title, back string, list func() []desk.Term) {
	ui.Show(func() bool { return len(list()) > 0 }, func() {
		section(title, func() {
			ui.For(list, func(x desk.Term) string { return x.Ref + x.Name }, func(x desk.Term) {
				between(func() bool { l := list(); return len(l) == 0 || l[0].Ref == x.Ref })
				ui.Row().Style(row, s.Padding(8, 12)).Children(func() {
					ui.Text(x.Name).Style(strong, s.Grow(1), s.MinWidth(0), oneLine)
					button(back, nil, bare, func() { m.Do(desk.Action{Do: desk.KeepWord, ID: x.Ref, Name: x.Name}) }).Label(back + " " + x.Name).Disabled(m.locked)
				})
			})
		})
	})
}
