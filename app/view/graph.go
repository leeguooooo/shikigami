package view

import (
	"fmt"
	"math"
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// inside is the circle a person is drawn in.
func inside(k desk.Known, c desk.Circle) desk.Circle {
	if c != "" {
		return c
	}
	for _, x := range sorts {
		if k.In(x) {
			return x
		}
	}
	return desk.Work
}

// role is somebody in a word: their title, or what they are to the user.
func (w *webbing) role(k desk.Known, c desk.Circle) string {
	for _, x := range k.Sides {
		if x.Circle != c {
			continue
		}
		for _, what := range []string{"title", "relation"} {
			if p := x.Of(what); p.Text != "" {
				return p.Text
			}
		}
	}
	return ""
}

// here are the people of the circle that shows, whatever is looked for.
func (w *webbing) here() []desk.Known {
	c := w.in()
	return slices.DeleteFunc(slices.Clone(w.web().People), func(k desk.Known) bool { return !k.In(c) || !w.inRoom(k) })
}

// staying are the people without those who left the company. Who is also a
// friend stays as that.
func staying(people []desk.Known) (out []desk.Known) {
	for _, k := range people {
		if k.Left != "" {
			k.Sides = slices.DeleteFunc(slices.Clone(k.Sides), func(x desk.Side) bool { return x.Circle == desk.Work })
			if len(k.Sides) == 0 {
				continue
			}
		}
		out = append(out, k)
	}
	return out
}

// drawable are those the graph shows.
func (w *webbing) drawable() []desk.Known {
	c, all, query := w.in(), w.narrowed(), w.query.Get() != ""
	return slices.DeleteFunc(staying(w.here()), func(k desk.Known) bool { return !k.In(c) || k.Seldom && !all || query && !w.found(k) })
}

// hardly counts those of the circle who are hardly known: they are in the list.
func (w *webbing) hardly() (n int) {
	for _, k := range w.here() {
		if k.Seldom {
			n++
		}
	}
	return n
}

// unsorted counts those who are in no circle yet.
func (w *webbing) unsorted() (n int) {
	for _, k := range w.web().People {
		if k.In(desk.Unsorted) {
			n++
		}
	}
	return n
}

// could are those who can be put into private life at once, by a key each.
func (w *webbing) could() (keys []string) {
	for _, k := range w.web().People {
		if !k.Could {
			continue
		}
		if i := slices.IndexFunc(k.Sides, func(x desk.Side) bool { return x.App != "lark" && x.Circle == desk.Unsorted }); i >= 0 {
			keys = append(keys, k.Sides[i].Key)
		}
	}
	return keys
}

// toSort opens the list at those.
func (w *webbing) toSort() {
	w.circle.Set(slices.Index(circles, desk.Unsorted))
	w.room.Set("")
	w.query.Set("")
	w.peopleTab.Set(1)
}

// undrawn is what shows where the graph has nobody, and the list has.
func (w *webbing) undrawn(none func()) {
	type rest struct {
		life bool
		n    int
		keys string // of those the user has talked with
	}
	ui.DynamicOn(func() rest {
		if w.narrowed() {
			return rest{}
		}
		if w.in() == desk.Life {
			return rest{true, w.unsorted(), strings.Join(w.could(), ",")}
		}
		return rest{false, w.hardly(), ""}
	}, func(x rest) {
		switch {
		case x.n == 0:
			none()
		case x.life:
			nothing(icons.Users, w.T.Hide.NoLife, "", func() {
				ui.Row().Style(s.Gap(8), s.Justify(s.Center), s.Wrap(true)).Children(func() {
					if x.keys != "" {
						button(w.T.Hide.PutIn(strings.Count(x.keys, ",")+1), nil, primary, func() { w.note(desk.Action{Do: desk.NoteMove, ID: x.keys, Tag: string(desk.Life)}) }).Disabled(w.locked)
					}
					button(w.T.Hide.UnsortedN(x.n), nil, plain, w.toSort)
				})
			})
		default:
			nothing(icons.Users, w.T.Hide.Seldom, "", func() { button(w.T.Net.More(x.n), nil, plain, func() { w.peopleTab.Set(1) }) })
		}
	})
}

// leavers counts who left the company among those of the circle.
func (w *webbing) leavers() (n int) {
	if c := w.in(); c != "" && c != desk.Work {
		return 0
	}
	for _, k := range w.web().People {
		if k.Left != "" {
			n++
		}
	}
	return n
}

func (w *webbing) graph() {
	area := ui.Box().Style(s.Position(s.Relative), s.Grow(1), s.MinHeight(0), s.Width(s.Fill), s.Overflow(s.Clip))
	size := area.Size()
	area.Children(func() {
		type frame struct {
			w, h   int
			circle desk.Circle
			room   string
			state  string
			often  int
		}
		// Only the window and the circle make all of it anew. Whoever comes or
		// goes is put in or taken out.
		var one lone
		at := ui.NewSignal[*laid](nil)
		ui.Watch(func() frame {
			z, n := size.Get(), w.web()
			return frame{int(z.Width) / 4 * 4, int(z.Height) / 4 * 4, w.in(), w.room.Get(), n.Counted.State, n.Counted.Often}
		}, func(x, last frame) {
			// While the window is drawn larger the old one stays until the new one
			// is ready. Another circle or group has other people.
			if x.w == 0 || x.circle != last.circle || x.room != last.room {
				at.Set(nil)
			}
			if x.w == 0 {
				one.drop()
				return
			}
			z := ui.Untrack(size.Get)
			w.lay(&one, z.Width, z.Height, func(l *laid) { at.Set(l) })
		})
		ui.DynamicOn(at.Get, func(l *laid) {
			if l != nil {
				w.drawn(l)
			}
		})
	})
}

// laid is a finished layout, and for whom it was made.
type laid struct {
	*chart
	people string
}

// atOnce so many people are laid out while the page waits. With hundreds that
// takes half a second, and at every step while the window is drawn larger.
const atOnce = 40

// lone does one thing at a time in the background, and after it only the last
// of those that were asked for meanwhile.
type lone struct {
	busy bool
	turn int
	next func()
}

func (o *lone) drop() { o.turn++; o.next = nil }

func (o *lone) do(m *Model, work func() func()) {
	o.drop()
	mine := o.turn
	run := func() {
		o.busy = true
		go func() {
			done := work()
			m.post(func() {
				o.busy = false
				if o.turn == mine {
					done()
				} else if next := o.next; next != nil {
					o.next = nil
					next()
				}
			})
		}()
	}
	if o.busy {
		o.next = run
		return
	}
	run()
}

// lay places everybody. What it needs is read before, as the state changes
// while it works.
func (w *webbing) lay(one *lone, width, height float32, done func(*laid)) {
	ui.Untrack(func() bool {
		people, key, circle, n, t := w.drawable(), w.places(), w.in(), w.web(), w.T
		note, rest, sort := w.pills(circle)
		names := map[int]string{}
		if circle != desk.Fans {
			for ring := range 4 {
				names[ring] = w.ringName(ring, n)
			}
		}
		work := func() *laid {
			c, left := fit(people, circle, width, height, circle != "" && len(people) <= fewLines, func(left int) (half float32) {
				more := ""
				if left += rest; left > 0 {
					more = t.Net.More(left)
				}
				for _, x := range []string{note, more, sort} {
					if x != "" {
						half += wideAt(x, 13)/2 + 22
					}
				}
				return half
			}, func(ring int) string { return names[ring] }, func(k desk.Known) string {
				if k.In(desk.Unsorted) {
					return t.Hide.Unsorted
				}
				return t.Net.Relates[kindOf(k)]
			})
			c.left = left
			return &laid{&c, key}
		}
		if len(people) <= atOnce {
			one.drop()
			done(work())
			return true
		}
		one.do(w.Model, func() func() { l := work(); return func() { done(l) } })
		return true
	})
}

// pills is what stands at the bottom: why nobody is counted, how many are not
// drawn besides those without room, and who is not sorted.
func (w *webbing) pills(circle desk.Circle) (note string, rest int, sort string) {
	if circle != desk.Fans {
		note = w.uncounted(w.web())
	}
	if loose := w.unsorted(); circle == desk.Life && loose > 0 {
		sort = w.T.Hide.UnsortedN(loose)
	}
	return note, w.undrawnOf(circle), sort
}

// places is all that decides where people stand. When they last talked does
// not: that changes all day.
func (w *webbing) places() string {
	var b strings.Builder
	c := w.in()
	for _, k := range w.drawable() {
		b.WriteString(k.ID)
		b.WriteByte(0)
		b.WriteString(k.Name)
		b.WriteByte(byte('0' + ringOf(k)))
		b.WriteString(teamOf(k))
		b.WriteByte(0)
		b.WriteString(kindOf(k))
		b.WriteByte(0)
		b.WriteString(w.role(k, inside(k, c)))
		for _, x := range sorts {
			if k.In(x) {
				b.WriteString(string(x))
			}
			b.WriteByte(0)
		}
	}
	return b.String()
}

// bonds is who belongs to whom among those of the graph, for as long as nobody
// changes.
type bonds struct {
	of     *desk.Net
	among  string // which of them are drawn
	people []desk.Known
	up     ties
	kin    map[string]map[string]bool
	rooms  map[string][]desk.Room
	mates  map[string]map[string][]string
}

func (w *webbing) bound(last *bonds) *bonds {
	n := w.snap.Get().Net
	among := strings.Join([]string{string(w.in()), w.room.Get(), w.query.Get(), w.sought.Get().query}, "\x00") + itoa(len(w.sought.Get().found))
	if last != nil && last.of == n && last.among == among {
		return last
	}
	x := w.web()
	return &bonds{n, among, w.drawable(), tied(x.People, x.Me), map[string]map[string]bool{}, map[string][]desk.Room{}, map[string]map[string][]string{}}
}

func (b *bonds) with(id string) ([]desk.Room, map[string][]string) {
	if b.mates[id] == nil {
		b.rooms[id], b.mates[id] = mates(b.people, id)
	}
	return b.rooms[id], b.mates[id]
}

func (b *bonds) near(id, f string) bool {
	if b.kin[f] == nil {
		b.kin[f] = b.up.kin(f)
		for _, k := range b.people {
			if k.ID == f && k.KinPair != nil && k.KinPair.State == "yes" {
				b.kin[f][k.KinPair.ID] = true
			}
		}
		_, in := b.with(f)
		for _, l := range in {
			for _, x := range l {
				b.kin[f][x] = true
			}
		}
	}
	return b.kin[f][id]
}

// upInk is for who reports to whom, apart from who talks to whom.
var upInk = s.LightDark(s.Hex("#b3651b"), s.Hex("#eba95f"))

// roomInk is for who is in the same group.
var roomInk = s.LightDark(s.Hex("#7a5bb5"), s.Hex("#b9a3e3"))

func (w *webbing) drawn(first *laid) {
	circle, width, height := first.circle, first.w, first.h
	now, drawn := ui.NewSignal(first.chart), first.people
	var one lone
	var take func(c *chart)
	// take shows a layout, with whoever came or went since it was made.
	take = func(c *chart) {
		drawn = ui.Untrack(w.places)
		if next, left, ok := c.after(ui.Untrack(w.drawable)); ok {
			next.left = left
			one.drop()
			now.Set(&next)
			return
		}
		w.lay(&one, width, height, func(l *laid) {
			if l.people == drawn {
				now.Set(l.chart)
			} else {
				take(l.chart)
			}
		})
	}
	ui.Watch(w.places, func(key, _ string) {
		if key != drawn {
			take(now.Peek())
		}
	})
	// The left half is private life, those who are not sorted, or both.
	type half struct {
		circle desk.Circle
		name   string
	}
	side := func() half {
		life, loose := false, false
		for _, k := range w.drawable() {
			life, loose = life || k.In(desk.Life), loose || k.In(desk.Unsorted)
		}
		switch {
		case loose && life:
			return half{desk.Unsorted, w.T.Hide.Beside}
		case loose:
			return half{desk.Unsorted, w.T.Hide.Unsorted}
		}
		return half{desk.Life, w.T.Net.Life}
	}
	var kept *bonds
	bound := func() *bonds { kept = w.bound(kept); return kept }
	over := ui.NewSignal("")
	focus := func() string {
		id := w.chosen.Get()
		if _, ok := now.Get().index[id]; ok {
			return id
		}
		return ""
	}
	bright := func(id string) bool {
		if w.query.Get() != "" {
			return w.found(w.person(id))
		}
		f, h := focus(), over.Get()
		return f == "" || bound().near(id, f) || h != "" && bound().near(id, h)
	}

	ground := ui.Box().Style(s.Position(s.Absolute), s.Left(0), s.Top(0), s.Width(s.Fill), s.Height(s.Fill))
	ground.Draw(func(p *ui.Painter, r ui.Rect) {
		c, side := now.Peek(), ui.Untrack(side).circle
		at, up := c.index, ui.Untrack(bound).up
		if c.split {
			p.Fill(ui.Rect{X: r.X, Y: r.Y, W: c.cx, H: r.H}, circleGround[side], 0)
			p.Fill(ui.Rect{X: r.X + c.cx, Y: r.Y, W: r.W - c.cx, H: r.H}, circleGround[desk.Work], 0)
		} else {
			p.Fill(r, circleGround[circle], 0)
		}
		round := func(path *ui.Path, f float64) *ui.Path {
			for i := range 121 {
				if x, y := c.point(2*math.Pi*float64(i)/120, f); i == 0 {
					path.MoveTo(r.X+x, r.Y+y)
				} else {
					path.LineTo(r.X+x, r.Y+y)
				}
			}
			return path.Close()
		}
		for _, o := range c.rings {
			if len(o.at) == 1 {
				p.StrokePath(round(&ui.Path{}, o.at[0]), 1, orbitInk)
				continue
			}
			// Several rows are one ring: a band with all of them on it.
			band := round(round(&ui.Path{}, o.at[0]), o.at[len(o.at)-1]).FillRule(ui.EvenOdd)
			p.FillPath(band, orbitInk.Alpha(.38))
			p.StrokePath(round(round(&ui.Path{}, o.at[0]), o.at[len(o.at)-1]), 1, orbitInk)
		}
		f, h := ui.Untrack(focus), over.Peek()
		if w.query.Peek() != "" {
			f = ""
		}
		draw := func(l []pt, thick float32, ink s.Color, dashed, arrow bool) {
			if len(l) < 2 {
				return
			}
			path := (&ui.Path{}).MoveTo(r.X+l[0].x, r.Y+l[0].y)
			for _, q := range l[1:] {
				path.LineTo(r.X+q.x, r.Y+q.y)
			}
			if dashed {
				path.Dash(0, 5, 5)
			}
			p.StrokePath(path, thick, ink)
			if arrow {
				p.FillPath(arrowhead(l, r, 7+thick), ink)
			}
		}
		chat := func(x spot, hot bool) {
			ink, thick := circleInk[inside(x.k, circle)].ink, float32(1.5)
			if hot {
				thick = 2.5
			} else if f != "" || w.query.Peek() != "" {
				ink = ink.Alpha(.25)
			}
			draw(c.path("me", x.k.ID), thick, ink, false, false)
		}
		// Only who talked with the user has a line to them.
		for _, x := range c.spots {
			if n := ringOf(x.k); !c.crowd && (n == 1 || n == 2) && x.k.ID != f && x.k.ID != h {
				chat(x, false)
			}
		}
		done := map[tie]bool{}
		for _, id := range []string{f, h} {
			i, ok := at[id]
			if !ok {
				continue
			}
			if n := ringOf(c.spots[i].k); n == 1 || n == 2 {
				chat(c.spots[i], true)
			}
			if pair := ui.Untrack(func() *desk.KinPair { return w.person(id).KinPair }); pair != nil && pair.State == "yes" {
				if _, visible := at[pair.ID]; visible {
					draw(c.path(id, pair.ID), 2.5, circleInk[desk.Life].ink, false, false)
				}
			}
			// Those of one group belong together, whoever they report to.
			_, in := kept.with(id)
			for _, l := range in {
				for _, x := range l {
					draw(c.path(id, x), 1.5, roomInk, false, false)
				}
			}
			for _, l := range []struct {
				of    []tie
				thick float32
			}{{up.above(id), 2.5}, {up.shared(id), 2.5}, {up.under(id), 1.3}} {
				for _, x := range l.of {
					if !done[x] {
						done[x] = true
						draw(c.path(x.from, x.to), l.thick, upInk, !x.sure, true)
					}
				}
			}
		}
	})
	ui.Watch(func() string {
		c, f, h := now.Get(), focus(), over.Get()
		key := fmt.Sprintf("%p|%s|%s|%s|%s", c, f, h, w.query.Get(), side().circle)
		for _, id := range []string{f, h} {
			if id != "" {
				b := bound()
				_, in := b.with(id)
				key += fmt.Sprint(w.person(id).KinPair, b.up.above(id), b.up.shared(id), b.up.under(id), in)
			}
		}
		return key
	}, func(string, string) { ground.Repaint() })

	ui.For(func() []sign { return now.Get().captions }, func(x sign) string { return itoa(x.ring) + x.text }, func(x sign) {
		b := ui.Text(x.text).Style(s.Position(s.Absolute), s.Left(x.box.x0), s.Top(x.box.y0), s.Width(x.box.x1-x.box.x0), s.FontSize(11), s.LineHeight(1.5), s.TextAlign(s.Center), s.TextColor(s.Palette.TextMuted), s.NoWrap(true))
		if x.ring > 0 {
			b.Style(s.Radius(9), s.Background(paper), s.FontWeight(s.Semibold))
		}
	})
	type bottom struct{ note, more, sort string }
	ui.DynamicOn(func() bottom {
		note, left, sort := w.pills(circle)
		more := ""
		if left += now.Get().left; left > 0 {
			more = w.T.Net.More(left)
		}
		return bottom{note, more, sort}
	}, func(l bottom) {
		if l == (bottom{}) {
			return
		}
		const wide = 320
		ui.Row().Style(s.Position(s.Absolute), s.Left(width/2-wide), s.Width(2*wide), s.Bottom(14), s.Gap(8), s.Justify(s.Center)).Children(func() {
			pill := func(x string, do func()) {
				if x == "" {
					return
				}
				ui.ButtonBase().Label(x).OnClick(do).Style(s.Height(34), s.Padding(0, 16), s.Radius(17), s.Background(quiet), s.NoShrink(true)).Children(func() {
					ui.Text(x).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(s.Palette.TextMuted), s.NoWrap(true))
				})
			}
			pill(l.note, w.toLearning)
			pill(l.more, func() { w.peopleTab.Set(1) })
			pill(l.sort, w.toSort)
		})
	})
	ui.DynamicOn(w.leavers, func(n int) {
		if n == 0 {
			return
		}
		text := w.T.Net.LeftN(n)
		ui.ButtonBase().Label(text).OnClick(func() {
			w.toLeft = true
			w.peopleTab.Set(1)
		}).Style(s.Position(s.Absolute), s.Right(14), s.Bottom(14), s.Height(34), s.Padding(0, 16), s.Radius(17), s.Background(goneTone.tint)).Children(func() {
			ui.Text(text).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(goneTone.ink), s.NoWrap(true))
		})
	})
	place := func(x, y float32) s.Attr { return s.Of(s.Position(s.Absolute), s.Left(x), s.Top(y)) }
	if circle == "" {
		zone := func(c desk.Circle, name string, side s.Attr) {
			ui.Text(name).Style(s.Position(s.Absolute), side, s.Top(10), s.FontSize(14), s.FontWeight(s.Semibold), s.TextColor(circleInk[c].ink), s.NoWrap(true))
		}
		ui.DynamicOn(side, func(x half) { zone(x.circle, x.name, s.Left(20)) })
		zone(desk.Work, w.circleName(desk.Work), s.Right(20))
		ui.DynamicOn(w.followers, func(n int) {
			if n == 0 {
				return
			}
			ui.ButtonBase().Label(w.T.Net.Followers(n)).OnClick(func() { w.circle.Set(3) }).
				Style(s.Position(s.Absolute), s.Left(14), s.Bottom(14), s.Height(34), s.Padding(0, 16), s.Radius(17), s.Background(circleInk[desk.Fans].tint)).Children(func() {
				ui.Text(w.T.Net.Followers(n)).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(circleInk[desk.Fans].ink), s.NoWrap(true))
			})
		})
	}
	ui.DynamicOn(func() pt { return pt{now.Get().cx, now.Get().cy} }, func(at pt) {
		ui.ButtonBase().Label(w.T.Net.Me).OnClick(func() { w.choose("") }).Style(place(at.x-meR-3, at.y-meR-3), s.Radius(meR+3), s.Padding(3), s.Background(paper)).
			Children(func() { w.contactPortrait("me", w.T.Net.Me, meR*2) })
	})
	ui.For(func() []seat {
		c := now.Get()
		out := make([]seat, len(c.spots))
		for i, x := range c.spots {
			in := inside(x.k, circle)
			out[i] = seat{x.k.ID, x.k.Name, w.role(x.k, in), in, ringOf(x.k), x.x, x.y, x.r, x.up, x.sub}
		}
		return out
	}, func(x seat) string { return x.id }, func(x seat) { w.node(x, func() bool { return bright(x.id) }, over) })
	// The name of the group stands on the line to the first of them. A click
	// shows all of that group.
	type tag struct {
		chat, name string
		at         box
	}
	ui.For(func() (out []tag) {
		c, id := now.Get(), focus()
		if id == "" {
			return nil
		}
		rooms, in := bound().with(id)
		var taken []box
		for _, r := range rooms {
			if len(in[r.Chat]) == 0 || r.Name == "" {
				continue
			}
			var at box
			free := false
			for _, to := range in[r.Chat] {
				if at, free = c.roomAt(c.path(id, to), min(120, wideAt(r.Name, 11)+14), taken); free {
					break
				}
			}
			// No name is better than one on somebody's face.
			if !free {
				continue
			}
			taken = append(taken, at)
			out = append(out, tag{r.Chat, r.Name, at})
		}
		return out
	}, func(x tag) tag { return x }, func(x tag) {
		ui.ButtonBase().Label(x.name).OnClick(func() { w.toRoom(x.chat) }).Style(place(x.at.x0, x.at.y0), s.Width(x.at.x1-x.at.x0), s.Justify(s.Center), s.Radius(9), s.Background(paper), s.Hover(s.Background(quiet))).Children(func() {
			ui.Text(x.name).Style(s.TextAlign(s.Center), s.FontSize(11), s.LineHeight(1.5), s.TextColor(roomInk), oneLine)
		})
	})
}

// roomAt is where a name so wide stands on a line without covering a picture or
// a name, as close to the middle of the line as there is room.
func (c *chart) roomAt(l []pt, width float32, taken []box) (box, bool) {
	if len(l) < 2 {
		return box{}, false
	}
	// The points of a straight line are only its ends.
	if len(l) == 2 {
		a, b := l[0], l[1]
		l = nil
		for i := range 41 {
			t := float32(i) / 40
			l = append(l, pt{a.x + (b.x-a.x)*t, a.y + (b.y-a.y)*t})
		}
	}
	free := func(b box) bool {
		if b.hits(box{c.cx - meR - 3, c.cy - meR - 3, c.cx + meR + 3, c.cy + meR + 3}, 1) {
			return false
		}
		for _, x := range c.spots {
			high := float32(nameHigh)
			if x.sub {
				high += subHigh
			}
			face := box{x.x - x.r - 3, x.y - x.r - 3, x.x + x.r + 3, x.y + x.r + 3}
			name := box{x.x - wide(x.k.Name)/2, face.y1, x.x + wide(x.k.Name)/2, face.y1 + high}
			if x.up {
				name.y0, name.y1 = face.y0-high, face.y0
			}
			if b.hits(face, 1) || b.hits(name, 0) {
				return false
			}
		}
		return !slices.ContainsFunc(taken, func(x box) bool { return b.hits(x, 2) }) &&
			!slices.ContainsFunc(c.captions, func(x sign) bool { return b.hits(x.box, 0) })
	}
	mid := len(l) / 2
	for off := range mid + 1 {
		for _, i := range []int{mid + off, mid - off} {
			if i < 0 || i >= len(l) {
				continue
			}
			if b := (box{l[i].x - width/2, l[i].y - 9, l[i].x + width/2, l[i].y + 9}); free(b) {
				return b, true
			}
		}
	}
	return box{}, false
}

// seat is all that a node shows.
type seat struct {
	id, name, role string
	in             desk.Circle
	ring           int
	x, y, r        float32
	up, sub        bool
}

// node is somebody in the graph: the picture, and the name on the side that is
// away from the middle.
func (w *webbing) node(x seat, bright func() bool, over *ui.Signal[string]) {
	id, in, role := x.id, x.in, x.role
	high := float32(nameHigh)
	if x.sub {
		high += subHigh
	}
	top := x.y - x.r - 3
	if x.up {
		top -= high
	}
	// No wider than it looks: a neighbour close by takes its own clicks.
	side := max(wide(x.name), x.r*2+6)
	if x.sub {
		side = max(side, labelWide)
	}
	b := ui.ButtonBase().Label(x.name).Tooltip(func() string { return dotted(role, w.terms(w.person(id))) }).
		OnClick(func() { w.choose(id) }).
		OnHover(func(in bool) {
			if in {
				over.Set(id)
			} else if over.Peek() == id {
				over.Set("")
			}
		}).
		Style(s.Position(s.Absolute), s.Left(x.x-side/2), s.Top(top), s.Width(side), s.Direction(s.Vertical), s.Align(s.Center), s.Opacity(func() float32 {
			if bright() {
				return 1
			}
			return .3
		}), ui.Animate(&ui.Transition{Opacity: true, Animation: ui.Animation{Duration: 160e6}}))
	picture := func() {
		ui.Box().Style(s.Radius(x.r+3), s.Padding(3), s.NoShrink(true), s.Background(func() s.Color {
			if w.chosen.Get() == id {
				return circleInk[in].ink
			}
			return paper
		})).Children(func() { w.contactPortrait(id, x.name, x.r*2) })
	}
	words := func() {
		weight, points := s.Weight(s.Semibold), float32(12.5)
		if x.ring == 3 {
			weight, points = 400, 12
		}
		ui.Column().Style(s.Height(high), s.Width(s.Fill), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			ui.Text(x.name).Style(s.FontSize(points), s.FontWeight(weight), s.LineHeight(1.3), s.MaxWidth(s.Fill), oneLine)
			if x.sub && role != x.name {
				ui.Text(role).Style(s.FontSize(11), s.LineHeight(1.25), s.TextColor(s.Palette.TextMuted), s.MaxWidth(s.Fill), oneLine)
			}
		})
	}
	b.Children(func() {
		if x.up {
			words()
			picture()
		} else {
			picture()
			words()
		}
	})
}

// followers are those of the audience who come often enough to be listed.
func (w *webbing) followers() (n int) {
	for _, k := range w.web().People {
		if k.In(desk.Fans) {
			n++
		}
	}
	return n
}

// arrowhead is the head of an arrow at the end of a line.
func arrowhead(l []pt, r ui.Rect, size float32) *ui.Path {
	tip, back := l[len(l)-1], l[0]
	for i := len(l) - 2; i >= 0; i-- {
		if back = l[i]; math.Hypot(float64(tip.x-back.x), float64(tip.y-back.y)) >= float64(size) {
			break
		}
	}
	long := float32(math.Hypot(float64(tip.x-back.x), float64(tip.y-back.y)))
	if long < .1 {
		return &ui.Path{}
	}
	dx, dy := (tip.x-back.x)/long, (tip.y-back.y)/long
	bx, by := tip.x-dx*size, tip.y-dy*size
	return (&ui.Path{}).MoveTo(r.X+tip.x, r.Y+tip.y).LineTo(r.X+bx-dy*size*.5, r.Y+by+dx*size*.5).LineTo(r.X+bx+dy*size*.5, r.Y+by-dx*size*.5).Close()
}
