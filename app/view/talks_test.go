package view

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
)

// whoOf is the label of the name beside a chat.
func (b *bench) whoOf(id string) string {
	c := b.m.chatOf(id)
	return b.m.T.Talks.Who(c.Name, b.m.calls(b.m.byOf(c), c))
}

// drag takes what says from to what says to.
func (b *bench) drag(from, to string) {
	b.Helper()
	at := func(s string) ui.Point {
		r, ok := b.tt.Find(s)
		if !ok {
			b.Fatalf("no %q in %q", s, b.tt.Texts())
		}
		return ui.Point{X: r.X + r.W/2, Y: r.Y + r.H/2}
	}
	b.tt.Drag(at(from), at(to))
	b.settle()
}

// A press on the name beside a chat gives it to another session, and undo
// brings back who had it.
func TestGiveAndUndo(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	w := b.m.T.Talks
	b.click(b.whoOf("c4"))
	b.has(w.NewHand)
	b.click("导出接口分页")
	if x := b.m.chatOf("c4").By; x != "s3" {
		t.Fatalf("with %q", x)
	}
	b.has(w.Gave(b.m.chatOf("c4").Name, "导出接口分页"), w.Told)
	b.click(b.m.T.Undo)
	if x := b.m.chatOf("c4").By; x != desk.OnCall {
		t.Fatalf("with %q after undo", x)
	}
}

// It is said when a chat is with them already, and a yes is asked before on-call begins in one that nobody answers.
func TestGiveAnswers(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	w := b.m.T.Talks
	c := b.m.chatOf("c4")
	load := carried{do: desk.GiveChat, id: c.ID, name: c.Name, app: c.App, from: desk.OnCall}
	b.m.give(load, desk.OnCall)
	b.settle()
	b.has(w.Same(c.Name, w.OnCall))
	// The list on the screen may be older than what the service knows.
	load.from = ""
	b.m.give(load, desk.OnCall)
	b.settle()
	b.has(w.Same(c.Name, w.OnCall))
	if b.m.question.Peek() != nil {
		t.Error("asked for what is so already")
	}
}

// A chat is dragged to a session on the left; what a name cannot take stays.
func TestDragChat(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	name := func(id string) string { return b.m.chatOf(id).Name }
	drag := func(from, to string) {
		t.Helper()
		b.drag(from, to)
	}
	drag(name("c4"), "埋点方案")
	if x := b.m.chatOf("c4").By; x != "s5" {
		t.Fatalf("with %q", x)
	}
	if b.m.lifted.Peek().id != "" {
		t.Error("still lifted")
	}
	drag(name("c4"), b.m.T.Talks.Nobody)
	if x := b.m.chatOf("c4").By; x != "s5" {
		t.Errorf("nobody took it: %q", x)
	}
	drag(name("c4"), b.m.T.Talks.OnCall)
	if x := b.m.chatOf("c4").By; x != desk.OnCall {
		t.Errorf("with %q", x)
	}
	// A matter goes by itself, and not to on-call.
	owner := func() string { return b.m.chatOf("c1").Things[0].Session }
	was, title := owner(), b.m.chatOf("c1").Things[0].Title
	drag(title, b.m.T.Talks.OnCall)
	if owner() != was {
		t.Error("on-call took a matter")
	}
	drag(title, "埋点方案")
	if x := b.m.chatOf("c1"); x.Things[0].Giving == nil || x.Things[0].Giving.To != "s5" || x.By != desk.OnCall { // its session is at work
		t.Errorf("%+v", b.m.chatOf("c1"))
	}
}

// A session at work answers first. The user can have it at once, or not at all.
func TestGiveLater(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	w := b.m.T.Talks
	c := b.m.chatOf("c3")
	give := func() {
		b.m.give(carried{do: desk.GiveChat, id: c.ID, name: c.Name, app: c.App, from: "s2"}, "s3")
		b.settle()
		b.has(w.After("导出接口分页"))
	}
	give()
	b.click(b.m.T.Cancel + " " + c.Name)
	if x := b.m.chatOf("c3"); x.By != "s2" || x.Giving != nil {
		t.Fatalf("%+v", x)
	}
	give()
	b.click(w.Now + " " + c.Name)
	if x := b.m.chatOf("c3"); x.By != "s3" || x.Giving != nil {
		t.Fatalf("%+v", x)
	}
}

// A closed session keeps its chat: it is opened again by the next message.
func TestClosedKeeps(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	c := b.m.chatOf("c8")
	b.has(b.m.T.Talks.Closed(c.SessionName))
	b.click(b.m.T.Talks.Nobody)
	if b.tt.HasText(c.Name) {
		t.Error("counts as nobody's")
	}
}

// The left column leads to the chats of one session, and says what it needs.
func TestSpots(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	w := b.m.T.Talks
	b.click("埋点方案")
	b.has(w.Need, w.Empty)
	b.click("星图发布")
	if !b.tt.HasText(b.m.chatOf("c3").Name) || !b.tt.HasText(b.m.chatOf("c1").Name) || b.tt.HasText(b.m.chatOf("c4").Name) {
		t.Errorf("%q", b.tt.Texts())
	}
	// A session that ends takes its list along.
	b.alter(func(x *desk.Snapshot) {
		x.Crew = slices.DeleteFunc(slices.Clone(x.Crew), func(h desk.Hand) bool { return h.ID == "s2" })
	})
	b.has(b.m.chatOf("c4").Name)
	// ⌘3 is the search of all sessions, closed ones too.
	b.m.Go(pageSessions)
	b.settle()
	b.has(b.m.T.SearchSessions)
	if b.m.page.Peek() != pageChats {
		t.Error("a page of its own")
	}
}

// Choosing an idle session keeps it in the folded group instead of shifting the list.
func TestIdleStaysFolded(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	w := b.m.T.Talks
	const idleName = "导出接口分页"
	if b.tt.HasText(idleName) {
		t.Fatal("idle session shown before unfolding")
	}
	b.click(w.Folded)
	find := func(s string) ui.Rect {
		t.Helper()
		r, ok := b.tt.Find(s)
		if !ok {
			t.Fatalf("no %q in %q", s, b.tt.Texts())
		}
		return r
	}
	foldedBefore, rowBefore, onCallBefore := find(w.Folded), find(idleName), find(w.OnCall)
	b.click(idleName)
	if b.m.spotted() != "s3" {
		t.Fatalf("spotted %q", b.m.spotted())
	}
	b.has(w.Empty)
	if got := find(w.Folded); got != foldedBefore {
		t.Errorf("folded row moved: %v -> %v", foldedBefore, got)
	}
	if got := find(idleName); got != rowBefore {
		t.Errorf("idle session moved: %v -> %v", rowBefore, got)
	}
	if got := find(w.OnCall); got != onCallBefore {
		t.Errorf("on-call row moved: %v -> %v", onCallBefore, got)
	}
	// Folding hides the row again without losing the selection.
	b.click(w.Folded)
	if b.m.spotted() != "s3" {
		t.Fatalf("spotted %q after folding", b.m.spotted())
	}
	if got := find(idleName); got.X == rowBefore.X {
		t.Errorf("idle session still shown in left column after folding: %v", got)
	}
	if got := find(w.OnCall); got.Y >= onCallBefore.Y {
		t.Errorf("folded group did not collapse: on-call %v -> %v", onCallBefore, got)
	}
}

// An older service knows no sessions to give a chat to.
func TestOldServiceGivesNothing(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	b.alter(func(x *desk.Snapshot) {
		x.Crew = nil
		x.Chats = slices.Clone(x.Chats)
		for i := range x.Chats {
			x.Chats[i].By, x.Chats[i].Things = "", nil
		}
	})
	if b.tt.HasText(b.m.T.Talks.NewHand) || b.tt.Click(b.whoOf("c4")) == nil {
		t.Error("offers what cannot be done")
	}
	b.has(b.m.chatOf("c2").SessionName, b.m.T.Talks.OnCall)
}

// A phone changes who answers, and shows no words of anybody.
func TestPhoneGives(t *testing.T) {
	b := phone(t, demo.Normal, pageChats, "zh-Hans", Remote{})
	b.m.chatTab.Set(1)
	b.settle()
	all := strings.Join(b.tt.Texts(), "\n")
	for _, x := range []string{b.m.chatOf("c1").Things[0].Title, "换成有线网以后好了"} {
		if strings.Contains(all, x) {
			t.Errorf("a phone shows %q", x)
		}
	}
	b.has(b.m.T.Talks.Matter(1))
	b.click(b.whoOf("c4"))
	b.tt.Advance(time.Second)
	b.click("埋点方案")
	if x := b.m.chatOf("c4").By; x != "s5" {
		t.Fatalf("with %q", x)
	}
}

// In a build that changes nothing, a chat stays where it is.
func TestReadOnlyGives(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	b.m.locked.Set(true)
	b.settle()
	if b.tt.Click(b.whoOf("c4")) == nil {
		t.Error("offered")
	}
	b.drag(b.m.chatOf("c4").Name, "埋点方案")
	if x := b.m.chatOf("c4").By; x != desk.OnCall {
		t.Errorf("with %q", x)
	}
}
