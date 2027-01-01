package view

import (
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// untitled puts sessions without a title beside those of the demo.
func untitled(b *bench, more ...desk.Hand) {
	b.alter(func(x *desk.Snapshot) {
		x.Crew = slices.Clone(x.Crew)
		for _, h := range more {
			h.Name, h.Untitled = "一个会话", true
			x.Crew = append(x.Crew, h)
		}
	})
	b.settle()
}

// A session without a title goes by its project and its AI, and by when it
// began only where that is the same.
func TestUntitledSessions(t *testing.T) {
	b := open(t, demo.Normal, pageChats)
	w, at := b.m.T.Talks, time.Now().Truncate(time.Minute)
	a := desk.Hand{ID: "codex-1", Project: "ledger", Agent: "codex", State: desk.Working, Began: at}
	untitled(b, a, desk.Hand{ID: "claude-1", Project: "ledger", Agent: "claude", State: desk.Working, Began: at}, desk.Hand{ID: "pi-1", Agent: "pi", State: desk.Working})
	b.has("ledger", "Codex", "Claude", "Pi")
	if b.tt.HasText("一个会话") || b.tt.HasText("codex-1") {
		t.Error(b.tt.Texts())
	}
	if x := b.m.handTitle(b.m.handNamed("pi-1")); x != w.NewHand {
		t.Error(x)
	}
	// A second Codex in the same project: both say since when.
	old := a
	old.ID, old.Began = "codex-2", time.Date(at.Year(), at.Month(), at.Day()-2, 12, 0, 0, 0, time.Local)
	untitled(b, old)
	b.has("Codex · "+at.Format("15:04"), "Codex · "+b.m.T.Leaves.Day(old.Began), "Claude")
	// And a third from the same day as the second: the day alone would not do.
	third := old
	third.ID, third.Began = "codex-3", old.Began.Add(time.Minute)
	untitled(b, third)
	b.has("Codex · "+b.m.T.Leaves.Day(old.Began)+" "+old.Began.Format("15:04"), "Codex · "+at.Format("15:04"))
	// The heading of its chats is the name in the list.
	b.m.spot.Set("codex-1")
	b.settle()
	if n := strings.Count(strings.Join(b.tt.Texts(), "\x00"), "ledger"); n < 3 || b.tt.HasText("一个会话") {
		t.Error(n, b.tt.Texts())
	}
	// Whom a chat can be given to is told apart the same way.
	b.m.spot.Set(spotAll)
	b.settle()
	b.click(b.whoOf("c4"))
	if b.tt.HasText("一个会话") {
		t.Error(b.tt.Texts())
	}
}

func TestUntitledShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip()
	}
	at := time.Now().Add(-3 * time.Minute)
	for _, lang := range []string{"zh-Hans", "en", "ja", "es"} {
		b := open(t, demo.Normal, pageChats)
		b.d.Speak(lang)
		b.m.Speak(words.For(lang))
		b.settle()
		b.tt = ui.NewTester(b.m.Main, 1080, 760)
		untitled(b,
			desk.Hand{ID: "codex-1", Project: "ledger", Agent: "codex", State: desk.Working, Began: at},
			desk.Hand{ID: "codex-2", Project: "ledger", Agent: "codex", State: desk.Working, Began: at.Add(2 * time.Minute)},
			desk.Hand{ID: "claude-1", Project: "starmap", Agent: "claude", State: desk.Working, Began: at},
			desk.Hand{ID: "claude-2", Project: "celadon-design-system-website", Agent: "claude", State: desk.Working, Began: at},
			desk.Hand{ID: "claude-3", Project: "celadon-design-system-website", Agent: "claude", State: desk.Working, Began: at.Add(-72 * time.Hour)},
			desk.Hand{ID: "claude-4", Project: "celadon-design-system-website", Agent: "claude", State: desk.Working, Began: at.Add(-73 * time.Hour)},
			desk.Hand{ID: "pi-1", Agent: "pi", State: desk.Working, Began: at})
		b.m.spot.Set("codex-1")
		b.settle()
		b.tt.Advance(time.Second)
		shoot(t, dir+"/untitled-"+lang+".png", b.tt.Image())
		b.m.spot.Set(spotAll)
		b.settle()
		b.click(b.whoOf("c4"))
		b.tt.Advance(time.Second)
		shoot(t, dir+"/pick-"+lang+".png", b.tt.Image())
	}
}
