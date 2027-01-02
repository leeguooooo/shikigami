package view

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

func (b *bench) ask(q string) {
	b.Helper()
	b.m.memoAsk.Set(q)
	b.settleFor(320 * time.Millisecond)
}

func TestMemory(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	b.has(w.Open, w.Settled, w.Where, "八月流水少的 3 笔查清了", w.Waits("供应商对接"), "登录改造上线")
	b.click("八月流水少的 3 笔查清了")
	b.has(w.Came, w.Steps, w.People, w.Places, w.Sessions, w.Notes, w.Why["cited"], "林知夏", "顾北辰", "对账脚本")
	// What is cut is gone from it, and the rest stays.
	b.click(w.Cut + " 顾北辰")
	if b.tt.HasText("顾北辰") || !b.tt.HasText("林知夏") {
		t.Errorf("shown: %q", b.tt.Texts())
	}
	b.click(w.Rename)
	b.click(w.Save)
	b.has("八月流水少的 3 笔查清了")
	// It asks before it forgets, and then goes back to the list.
	b.click(w.Forget)
	b.has("忘掉这件事？")
	b.click(b.m.T.Ask[desk.ForgetThing].Yes)
	b.settle()
	if b.m.memo.Peek().Open != "" || b.tt.HasText("八月流水少的 3 笔查清了") {
		t.Errorf("still there: %q", b.tt.Texts())
	}
}

// What waits for the user says so, and not the word that the service has for them.
func TestMemoryWaitsForYou(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T
	b.has(w.Daily.WaitsYou)
	b.click(find(b.m.memo.Peek().List.Matters, func(x desk.Thing) bool { return x.Waits == "me" }).Title)
	b.has(w.Daily.WaitsYou)
	if b.tt.HasText(w.Memory.Waits("me")) {
		t.Errorf("shown: %q", b.tt.Texts())
	}
}

// What nothing was heard of for long is below the rest, and is not called done.
func TestMemoryQuiet(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	x := find(b.m.memo.Peek().List.Matters, func(x desk.Thing) bool { return x.Quiet })
	all := b.tt.Texts()
	if a, c, d := slices.Index(all, w.Open), slices.Index(all, w.Settled), slices.Index(all, w.Quiet); a < 0 || c < a || d < c || slices.Index(all, x.Title) < d {
		t.Fatalf("in this order: %q", all)
	}
	b.click(x.Title)
	b.has(w.Waits(x.Waits) + " · " + w.Quiet)
	if b.tt.HasText(w.Done) {
		t.Error("called done")
	}
}

// Two that may be one are asked about once, and either answer can be taken back.
func TestMemorySame(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	b.has(w.Same, w.SameYes, w.SameNo)
	b.click(w.SameNo)
	if b.tt.HasText(w.Same) {
		t.Fatal("asked again")
	}
	b.click(b.m.T.Undo)
	b.has(w.Same)
	b.click(w.SameYes)
	if b.tt.HasText(w.Same) || len(b.m.memo.Peek().List.Matters) != 5 {
		t.Errorf("shown: %q", b.tt.Texts())
	}
}

// A day that does not belong there is taken out, and put back.
func TestMemorySplit(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	b.m.openThing("t1")
	b.settle()
	x := find(b.m.memo.Peek().One.Steps, func(x desk.Turn) bool { return x.Apart })
	b.click(w.Split + " " + x.Text)
	if b.tt.HasText(w.Split) {
		t.Fatal("still there")
	}
	b.click(b.m.T.Undo)
	b.has(w.Split)
}

// A date that was agreed there is one of its links and opens the page of dates.
func TestMemoryDate(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	b.click("八月流水少的 3 笔查清了")
	b.has(b.m.T.Memory.Dates, b.m.T.Memory.Why["agreed"])
	b.click(b.m.T.Open + " 交季度总结")
	if b.m.Page() != pageDates {
		t.Fatalf("on %s", b.m.Page())
	}
}

// Where no daily report is made, the page says so and has the way out.
func TestMemoryWithoutReports(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	if b.tt.HasText(w.OffAI) || b.tt.HasText(w.OffPaused) {
		t.Error("a hint for nothing")
	}
	b.alter(func(x *desk.Snapshot) { x.Paused = true })
	b.has(w.OffPaused, b.m.T.ResumeAll)
	b.alter(func(x *desk.Snapshot) { x.Paused, x.AI = false, &desk.AI{} })
	b.has(w.OffAI)
	b.click(w.ChooseAI)
	if b.m.Page() != pageSettings {
		t.Fatalf("on %s", b.m.Page())
	}
}

func TestMemorySearch(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	b.ask("登录")
	b.has(w.Found, "登录改造上线", w.Answer)
	if b.tt.HasText(w.From) {
		t.Error("an AI was asked although nobody wanted it")
	}
	b.click(w.Answer)
	b.has(w.From, "15:20 发完，没有报错")
	b.ask("服务器密码")
	b.has(w.NotFound, w.NoSecrets)
	b.ask("")
	b.has(w.Open, w.Settled)
}

// The way from somebody to what there is with them, and back.
func TestMemoryOfSomebody(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	w := b.m.T.Memory
	b.m.MemoryList.Set(0)
	b.m.showPerson("p1")
	b.settleFor(80 * time.Millisecond)
	b.settle()
	b.has(w.With("林知夏"))
	b.click(w.OpenMap)
	b.settleFor(80 * time.Millisecond)
	b.click("导出接口改成每页 50 条")
	b.click(w.Story)
	b.has(w.Came)
	if b.m.Page() != pageMemory {
		t.Fatalf("on %s", b.m.Page())
	}
	b.click(b.m.T.Open + " 林知夏")
	if b.m.Page() != pagePeople {
		t.Fatalf("on %s", b.m.Page())
	}
	b.settleFor(80 * time.Millisecond)
	b.m.MemoryList.Set(1) // whoever likes the list better gets that
	b.click(w.OpenMap)
	b.settleFor(80 * time.Millisecond)
	if x := b.m.memo.Peek(); x.Who != "p1" || len(x.List.Matters) != 2 {
		t.Errorf("shows %+v", x.List)
	}
	// The choice of map or list is there too, and the map has them in the middle.
	b.click(b.m.T.Net.AsMap)
	b.settleFor(80 * time.Millisecond)
	if b.middle() != "林知夏" {
		t.Errorf("in the middle: %s", b.middle())
	}
	b.click(w.Title) // the row in the sidebar, once more
	b.settleFor(80 * time.Millisecond)
	if x := b.m.memo.Peek(); len(x.Way) != 0 || x.Map.Centre == nil || x.Map.Centre.Ref != "" {
		t.Errorf("not at the beginning: %+v", x.Way)
	}
	b.click(b.m.T.People)
	b.click(w.Title) // and from another page it leads here
	if b.m.Page() != pageMemory {
		t.Fatalf("on %s", b.m.Page())
	}
	b.m.MemoryList.Set(1)
	b.m.With("p1", "林知夏")
	b.settleFor(80 * time.Millisecond)
	b.click(w.All)
	if x := b.m.memo.Peek(); x.Who != "" || len(x.List.Matters) != 6 {
		t.Errorf("shows %+v", x.List)
	}
	// An older shikigami has none.
	b.alter(func(x *desk.Snapshot) { x.Memory = nil })
	for _, p := range b.m.Places() {
		if p.ID == pageMemory {
			t.Error("the page shows")
		}
	}
}

func TestMemoryShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip("SHOTS")
	}
	for _, tag := range words.Tags {
		b := open(t, demo.Normal, pageMemory)
		b.speak(tag)
		shot := func(name string) {
			shoot(t, filepath.Join(dir, name+"-"+tag+".png"), b.tt.Image())
		}
		shot("list")
		b.m.openThing("t1")
		b.settle()
		shot("one")
		b.m.showPerson("p1")
		b.settleFor(80 * time.Millisecond)
		b.settle()
		shot("card")
	}
}

func TestMemoryActivityDates(t *testing.T) {
	if span := historyMonth(dayOf("2024-03-31"), -1); span.Start != "2024-02-01" || span.End != "2024-02-29" {
		t.Fatal(span)
	}
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T.Memory
	b.m.With("p1", "林知夏")
	b.settle()
	b.has(w.ActivityDate, w.With("林知夏"))
	b.click(w.ActivityDate)
	b.click(w.LastMonth)
	if x := b.m.memo.Peek(); x.Who != "p1" || x.span() != historyMonth(b.m.now.Peek().Local(), -1) {
		t.Fatal(x.Who, x.span())
	}
	b.m.loadHistory(desk.MemoryRange{Start: "1999-01-01", End: "1999-01-01"})
	b.settle()
	b.has(w.NoDates, w.AllDates)
	b.click(w.AllDates)
	if x := b.m.memo.Peek(); x.Who != "p1" || x.List.Total != 2 || x.span() != (desk.MemoryRange{}) {
		t.Fatal(x.Who, x.List.Total, x.span())
	}
}
