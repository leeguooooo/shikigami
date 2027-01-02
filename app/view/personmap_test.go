package view

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

func (b *bench) card(who string) {
	b.m.showPerson(who)
	b.settleFor(80 * time.Millisecond)
	b.settle()
}

// From somebody's card to the map with them in the middle, one step back to the
// card, and from the map to the card of somebody else.
func TestPersonMap(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	b.m.MemoryList.Set(0)
	w := b.m.T.Memory
	b.card("p1")
	b.has(w.With("林知夏"), w.OpenMap)
	if b.tt.HasText(b.m.T.Recall.Open) {
		t.Error("what is on the small map is listed again")
	}
	b.click(w.OpenMap + " 林知夏")
	b.settleFor(80 * time.Millisecond)
	if b.m.Page() != pageMemory || b.middle() != "林知夏" {
		t.Fatalf("on %s, around %s", b.m.Page(), b.middle())
	}
	b.goBack()
	if b.m.Page() != pagePeople {
		t.Fatalf("on %s", b.m.Page())
	}
	b.settleFor(80 * time.Millisecond)
	b.click(w.OpenMap)
	b.settleFor(80 * time.Millisecond)
	first := b.m.memo.Peek().Map.Near[0]
	b.m.stepTo(stop{first.Kind, first.Ref, first.Name})
	b.settle()
	b.goBack()
	if b.middle() != "林知夏" {
		t.Fatalf("around %s", b.middle())
	}
	b.click(b.m.T.Open + " 林知夏")
	if b.m.Page() != pagePeople {
		t.Fatalf("on %s", b.m.Page())
	}
	// The map is where it was.
	b.m.Go(pageMemory)
	b.settleFor(80 * time.Millisecond)
	if b.middle() != "林知夏" {
		t.Fatalf("around %s", b.middle())
	}
	b.click(w.Recent)
	b.settle()
	if x := b.m.memo.Peek(); len(x.Way) != 0 {
		t.Fatalf("still on the way: %+v", x.Way)
	}
}

// Somebody without a matter has the reason instead of an empty map.
func TestPersonWithoutMap(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	got, err := b.d.Things(t.Context(), "p3")
	if err != nil || got.Total != 0 {
		t.Fatalf("p3 has %d: %v", got.Total, err)
	}
	b.card("p3")
	b.has(b.m.T.Memory.NoMap)
	if b.tt.HasText(b.m.T.Memory.OpenMap) {
		t.Error("a map of nothing")
	}
}

// personMap is made up: much around somebody.
func personMap(tag string, name func(string) string) desk.Around {
	at := desk.Moment{Time: time.Now().Add(-26 * time.Hour)}
	r := map[string][]string{
		"zh-Hans": {"八月流水少的 3 笔", "退款超时改到 30 秒", "对账联调", "对账口径统一", "对账脚本", "登录改造上线", "周四对账会", "流水单号", "对账规则", "埋点方案"},
		"en":      {"3 payments missing in August", "Refund timeout set to 30 seconds", "Ledger integration", "One rule for settlement", "Ledger script", "New sign-in released", "Thursday settlement call", "payment number", "Settlement rules", "Analytics plan"},
		"ja":      {"8 月の入金 3 件の不足", "返金のタイムアウトを 30 秒に", "照合の連携", "照合ルールの統一", "照合スクリプト", "新しいログインの公開", "木曜の照合会議", "入金番号", "照合ルール", "計測の設計"},
		"es":      {"Faltan 3 pagos de agosto", "Reembolsos: límite de 30 segundos", "Integración de pagos", "Una sola regla de conciliación", "Script de pagos", "Nuevo inicio de sesión publicado", "Reunión del jueves", "número de pago", "Reglas de conciliación", "Plan de analítica"},
	}[tag]
	var a desk.Around
	near := func(kind, ref, n, state, waits string, both int) {
		tie := desk.Bond{Why: "with", At: at}
		if both > 0 {
			tie.Why, tie.N = "together", both
		}
		from := []desk.Whence{{Kind: "chat", App: "lark", Name: r[2], At: at, Made: "ai", Ref: "lark:c2"}}
		if kind != "chat" {
			from = append(from, desk.Whence{Kind: "session", App: "claude", Name: r[4], At: at, Made: "ai", Ref: "claude-s1", ID: "s1"})
		}
		a.Near = append(a.Near, desk.Mote{Origins: from, Kind: kind, Ref: ref, ID: ref, Name: n, State: state, Waits: waits, Tie: tie, Close: 1 - .1*float32(len(a.Near)), At: at})
	}
	a.Centre = &desk.Mote{Kind: "person", Ref: "p1", ID: "p1", Name: name("p1"), N: 9, At: at}
	defer func() { a.Centre.Origins = a.Near[0].Origins }()
	near("matter", "m1", r[0], "waits", name("p2"), 0)
	near("matter", "m2", r[1], "waits", "me", 0)
	near("person", "p2", name("p2"), "", "", 4)
	near("chat", "lark:c2", r[2], "", "", 4)
	near("matter", "m3", r[3], "done", "", 0)
	near("person", "p4", name("p4"), "", "", 3)
	near("session", "s1", r[4], "", "", 2)
	near("matter", "m4", r[5], "done", "", 0)
	far := func(kind, ref, n, state string, i int) {
		a.Far = append(a.Far, desk.Mote{Kind: kind, Ref: ref, ID: ref, Name: n, State: state, Of: []desk.Bond{{I: i, Why: "given", At: at}}})
	}
	far("date", "d1", r[6], "", 0)
	far("word", "w1", r[7], "", 0)
	far("note", "n1", r[8], "", 4)
	far("person", "p3", name("p3"), "", 5)
	far("matter", "m5", r[9], "going", 5)
	far("project", "j1", "ledger", "", 6)
	for i := range 11 {
		a.Rest = append(a.Rest, desk.Mote{Kind: "matter", Ref: string(rune('a' + i)), Name: r[i%10], State: "done", Tie: desk.Bond{Why: "with", At: at}})
	}
	a.More = len(a.Rest)
	return a
}

func (b *bench) around(a desk.Around) {
	b.m.recalled(func(x *memoed) { x.mapped([]stop{{a.Centre.Kind, a.Centre.Ref, a.Centre.Name}}, a) })
	b.settle()
}

// One kind alone fills the map anew, the list beside it goes along, and what is
// still open comes first there.
func TestMapOfOneKind(t *testing.T) {
	b := openMap(t, demo.Normal, "zh-Hans", 1240, 800)
	w := b.m.T.Memory
	a := personMap("zh-Hans", func(id string) string { return b.m.owner(id).Name })
	b.around(a)
	before := berths(a, 727, 747)
	b.click(w.Sieve + " " + w.Sieves[1])
	got := b.mapNow()
	if len(got.Near) != 2 || got.More != 0 || len(got.Far) != 0 {
		t.Fatalf("still open: %+v", got)
	}
	if after := berths(got, 727, 747); after[1] == before[1] && after[2] == before[2] {
		t.Error("nothing moved")
	}
	b.tt.Advance(2 * time.Second)
	if x, _ := b.tt.AccessNamed(a.Near[1].Name); x.Bounds.X > 400 { // it goes there, too
		t.Errorf("still at %v", x.Bounds)
	}
	b.click(w.Sieve + " " + w.Sieves[2])
	if got = b.mapNow(); len(got.Near) != 8 || got.More != 7 {
		t.Errorf("matters: %d and %d", len(got.Near), got.More)
	}
	b.click(w.Sieve + " " + w.Sieves[0])
	b.m.stepTo(stop{})
	b.settle()
	l := runningFirst(a.Near)
	if !running(l[0]) || !running(l[1]) || !over(l[7]) || !over(l[6]) {
		t.Errorf("in this order: %+v", l)
	}
	if on, _, _ := smallSpots(a); len(on) != 6 || !running(on[0].Mote) || !running(on[1].Mote) {
		t.Errorf("on the small map: %+v", on)
	}
	// A choice that takes nothing away, or leaves nothing, is none.
	b.around(desk.Around{Centre: a.Centre, Near: slices.Clone(a.Near[:2])})
	if of := b.m.sifting(); of != nil {
		t.Errorf("two things, and still %v", of)
	}
}

func (b *bench) mapNow() desk.Around { b.settle(); return b.m.shownMap() }

func TestPersonMapShots(t *testing.T) {
	dir := os.Getenv("MAPS")
	if dir == "" {
		t.Skip("MAPS")
	}
	for _, tag := range words.Tags {
		shot := func(b *bench, n string) {
			b.settle()
			b.settleFor(80 * time.Millisecond)
			b.settle()
			b.tt.Advance(2 * time.Second)
			b.tt.Frame()
			shoot(t, filepath.Join(dir, n+"-"+tag[:2]+".png"), b.tt.Image())
		}
		b := openMap(t, demo.Normal, tag, 1240, 800)
		w := b.m.T.Memory
		a := personMap(tag, func(id string) string { return b.m.owner(id).Name })
		b.around(a)
		shot(b, "p-map")
		b.tt.SetDark(true)
		shot(b, "p-map-dark")
		b.tt.SetDark(false)
		b.click(w.Sieve + " " + w.Sieves[1])
		shot(b, "p-map-open")
		n := openMap(t, demo.Normal, tag, 760, 800)
		n.around(a)
		shot(n, "p-map-narrow")
		c := open(t, demo.Normal, pageHome)
		if tag != "zh-Hans" {
			continue
		}
		c.card("p1")
		shot(c, "p-card")
		c = open(t, demo.Normal, pageHome)
		c.card("p3")
		shot(c, "p-card-none")
	}
}

func TestWhereItComesFrom(t *testing.T) {
	b := openMap(t, demo.Normal, "zh-Hans", 1240, 800)
	t4 := b.m.T.Memory
	no := false
	at := desk.Moment{Time: b.m.now.Peek().Add(-48 * time.Hour)}
	for _, x := range []struct {
		o    desk.Whence
		want []string
	}{
		{desk.Whence{Kind: "recording", Name: "周会", At: at, Exact: &no, Made: "ai"}, []string{"周会", "左右", t4.Whence.Nowhere, t4.Whence.Heard}},
		{desk.Whence{Kind: "chat", App: "wechat", Name: "顾北辰", Who: "me", At: at, Made: "said"}, []string{"微信", "顾北辰", t4.Whence.Me, t4.Whence.Made["said"]}},
		{desk.Whence{Kind: "user", Name: "对账", Made: "user"}, []string{"对账 · " + t4.Whence.Made["user"]}},
	} {
		for _, s := range x.want {
			if got := b.m.originOf(x.o); !strings.Contains(got, s) {
				t.Errorf("%q lacks %q", got, s)
			}
		}
	}
	b.m.stepTo(stop{"matter", "t1", ""})
	b.settleFor(80 * time.Millisecond)
	b.settle()
	b.has(t4.Whence.From)
	if list := b.m.memo.Peek().Map.Centre.Origins; len(list) != 2 {
		t.Errorf("%+v", list)
	}
	for _, o := range b.m.memo.Peek().Map.Centre.Origins {
		if label, do := b.m.toOrigin(o); label == "" || do == nil {
			t.Errorf("no way back to %+v", o)
		}
	}
}

func TestPersonMapFitsSmallWindow(t *testing.T) {
	for _, tag := range []string{"zh-Hans", "en", "ja", "es"} {
		a, all := fitting(personMap(tag, func(string) string { return "Andrés Lozano" }), 547, 434)
		if tight(all, 547) || !running(a.Near[0]) || !running(a.Near[1]) {
			t.Errorf("%s: %d around it, %+v", tag, len(a.Near), all)
		}
	}
}

func TestFamilyHintsAndPair(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	b.card("p1")
	b.alter(func(x *desk.Snapshot) {
		n := *x.Net
		n.People = slices.Clone(n.People)
		for i, p := range n.People {
			if p.ID == "p1" {
				n.People[i].CircleHints = []desk.CircleHint{{Kind: "primaryClass", Count: 1}, {Kind: "gaming", Count: 2}}
				n.People[i].KinPair = &desk.KinPair{ID: "p2", Ref: "one", Name: "周叔", Role: "大姨", Other: "姨夫", State: "ask"}
			}
		}
		x.Net = &n
	})
	w := b.m.T.Connections()
	b.has(w.Topics["primaryClass"], w.Topics["gaming"]+" × 2", w.Ask("大姨", "姨夫", "周叔"))
}
