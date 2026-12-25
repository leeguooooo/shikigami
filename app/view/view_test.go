package view

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

type bench struct {
	*testing.T
	m    *Model
	d    *demo.Service
	tt   *ui.Tester
	todo chan func()
}

func open(t *testing.T, scene demo.Scene, page string) *bench {
	b := &bench{T: t, d: demo.New(scene, "zh-Hans"), todo: make(chan func(), 64)}
	b.d.Delay = 0
	b.m = NewModel(b.d, words.For("zh-Hans"), func(fn func()) { b.todo <- fn })
	b.m.page.Set(page)
	b.tt = ui.NewTester(b.m.Main, 1080, 1600)
	b.m.Start()
	t.Cleanup(func() { b.m.Stop(); b.tt.Close() })
	b.settle()
	return b
}

// settle runs what the service posts until it is quiet.
func (b *bench) settle() {
	for {
		select {
		case fn := <-b.todo:
			fn()
			b.tt.Frame()
		case <-time.After(60 * time.Millisecond):
			b.tt.Advance(300 * time.Millisecond)
			return
		}
	}
}

// settleFor waits first for what starts after a while.
func (b *bench) settleFor(d time.Duration) {
	time.Sleep(d)
	b.settle()
}

func (b *bench) click(s string) {
	b.Helper()
	if err := b.tt.Click(s); err != nil {
		b.Fatalf("%v; shown: %q", err, b.tt.Texts())
	}
	b.settle()
}

func (b *bench) state(id string) desk.State { return b.m.chatOf(id).State }

func TestEveryPage(t *testing.T) {
	for _, scene := range demo.Scenes {
		for _, page := range []string{pageHome, pageChats, pageSessions, pageMail, pagePeople, pageSettings} {
			t.Run(string(scene)+"/"+page, func(t *testing.T) {
				b := open(t, scene, page)
				if page == pagePeople && scene == demo.Normal {
					b.click("标签规则")
				}
				if u := b.tt.Untracked(); len(u) > 0 {
					t.Errorf("read once and never again: %v", u)
				}
			})
		}
	}
}

func TestSwitchOffAndOn(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	b.click("接管 林知夏")
	if b.state("c1") != desk.Held {
		t.Fatal(b.state("c1"))
	}
	b.click("接管 林知夏")
	if b.state("c1") != desk.Covered || b.m.question.Peek() != nil {
		t.Fatal(b.state("c1"), b.m.question.Peek())
	}
}

// Covering a new chat asks; without the yes its switch goes back.
func TestCoverAsks(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	b.click("接管 苏木")
	if !b.tt.HasText("接管「苏木」？") || b.state("o1") != "" {
		t.Fatalf("not asked first: %v %q", b.m.question.Peek(), b.tt.Texts())
	}
	b.click("取消")
	if b.tt.Checked("接管 苏木") {
		t.Error("the switch stayed on")
	}
	b.click("接管 苏木")
	b.tt.Key(0, ui.KeyEscape)
	b.settle()
	if b.tt.Checked("接管 苏木") || b.state("o1") != "" {
		t.Error("the switch stayed on after Escape")
	}
}

// Return on a question just opened is not a yes.
func TestReturnDoesNotAgree(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	b.click("同意…")
	b.tt.Key(0, ui.KeyEnter)
	b.settle()
	if n := len(b.m.snap.Peek().Asks); n != 3 {
		t.Fatalf("%d requests left", n)
	}
	b.click("同意…")
	b.click("同意")
	if n := len(b.m.snap.Peek().Asks); n != 2 {
		t.Fatalf("%d requests left", n)
	}
}
