package view

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// Nobody has to have Codex: the one that is there is asked, and before the
// first learning the user chooses among them.
func TestChooseAI(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	ai := func() *desk.AI { return b.m.snap.Peek().AI }
	b.alter(func(x *desk.Snapshot) { x.Learning = desk.Learning{} })
	b.m.Do(desk.Action{Do: desk.Learn, App: desk.Lark})
	b.settle()
	b.has("开始梳理？", "Claude Code", "已登录", "OpenCode", "装了，还没登录", "Ollama", "正在这台 Mac 上运行")
	b.click("Ollama")
	b.has("qwen3:14b")
	b.click("开始")
	if x := ai(); x.On != "ollama" || x.Model != "qwen3:14b" || !x.Chosen {
		t.Errorf("%+v", x)
	}
	if !b.m.snap.Peek().Learning.On {
		t.Error("does not learn")
	}
}

// What keeps the AI in use from working is said with what helps, in all
// languages, and the variable is named.
func TestLackingAI(t *testing.T) {
	b := within(t, demo.Normal, setAI)
	w := b.m.T.AI
	is := func(x desk.FoundAI) {
		b.alter(func(s *desk.Snapshot) {
			s.AI = &desk.AI{On: x.ID, Name: x.Name, Chosen: true, Found: []desk.FoundAI{x}}
		})
		b.settle()
	}
	is(desk.FoundAI{ID: "codex", Name: "Codex", Why: "key", Lacks: "RELAY_KEY"})
	b.has(w.Lack("key", "Codex", "RELAY_KEY"), w.Again)
	if b.tt.HasText(b.m.T.Extras.SignIn("Codex")) {
		t.Error("offers to sign in")
	}
	is(desk.FoundAI{ID: "codex", Name: "Codex", Why: "keychain"})
	b.has(w.Lack("keychain", "Codex", ""), b.m.T.Extras.SignIn("Codex"))
	// None is in use yet, since the only one here is not ready.
	b.alter(func(s *desk.Snapshot) {
		s.AI = &desk.AI{Found: []desk.FoundAI{{ID: "codex", Name: "Codex", Why: "key", Lacks: "RELAY_KEY"}}}
	})
	b.settle()
	b.has(w.Lack("key", "Codex", "RELAY_KEY"))
	is(desk.FoundAI{ID: "codex", Name: "Codex", Ready: true})
	if b.tt.HasText(b.m.T.Extras.SignIn("Codex")) {
		t.Error("offers to sign in")
	}
	for _, lang := range []string{"zh-Hans", "en", "ja", "es"} {
		w := words.For(lang).AI
		for _, why := range []string{"signin", "key", "keychain", ""} {
			if x := w.Lack(why, "Codex", "RELAY_KEY"); x == "" || strings.Contains(x, "{") || strings.Contains(x, "RELAY_KEY") != (why == "key") {
				t.Errorf("%s %s: %q", lang, why, x)
			}
		}
		if w.HowTo == "" {
			t.Error(lang)
		}
	}
}

// What the background took is one line, and by feature once it is pressed. What
// an AI does not tell is not guessed.
func TestAISpent(t *testing.T) {
	b := within(t, demo.Normal, setAI)
	b.has("今天用了多少", "约 12 万 token，最多的是写回复")
	if b.tt.HasText("最近 7 天") {
		t.Error("unfolded from the start")
	}
	b.tt = ui.NewTester(b.m.Main, 1080, 5000) // it is far down
	b.settle()
	b.click("今天用了多少")
	b.has("最近 7 天", "64 次 · 约 74 万 token，另有 2 次不知道", "看邮件", "9 次 · 约 5.8 万 token", b.m.T.AI.SpentNote)
	b.alter(func(s *desk.Snapshot) {
		x := *s.AI
		x.Spent = &desk.AISpent{Week: []desk.AIFor{{AISum: desk.AISum{N: 3, Unknown: 3}, For: "newer than this app", With: []string{"Pi"}}}}
		s.AI = &x
	})
	b.settle()
	b.has("今天还没有问过 AI", "其他", "3 次 · 用量不知道")
	b.alter(func(s *desk.Snapshot) { x := *s.AI; x.Spent = nil; s.AI = &x }) // an older service
	b.settle()
	if b.tt.HasText("今天用了多少") {
		t.Error("shown without numbers")
	}
	for _, lang := range []string{"zh-Hans", "en", "ja", "es"} {
		w := words.For(lang).AI
		if len(w.For) != 11 || w.Took(0, 0, 1) == "" || w.Took(1_250_000, 1, 2) == w.Took(1_250_000, 0, 2) || w.SpentSub("a", "b") == "" {
			t.Errorf("%s: %+v", lang, w.For)
		}
	}
}

// WeChat has no question of its own: the choice comes first, once.
func TestChooseAIForWeChat(t *testing.T) {
	b := open(t, demo.Normal, pagePeople)
	b.click(b.m.T.Net.Sources)
	learns := func() int { return len(b.m.studied(desk.WeChat)) }
	had := learns()
	var off string
	for _, k := range b.m.web().People {
		for _, x := range k.Sides {
			if x.Learn != nil && !x.Learn.On && off == "" {
				off = x.Key
			}
		}
	}
	begin := func() { b.m.learnWith(desk.Action{Do: desk.NoteLearn, ID: off, Text: "on"}); b.settle() }
	begin()
	b.has("用哪个 AI 来读？")
	b.click(b.m.T.Cancel)
	if learns() != had {
		t.Error("learns after a no")
	}
	begin()
	b.click(b.m.T.AI.Use)
	if x := b.m.snap.Peek().AI; learns() != had+1 || !x.Chosen || x.On != "claude" {
		t.Error(learns(), x)
	}
	b.m.note(desk.Action{Do: desk.NoteLearn, ID: off, Text: "off"})
	b.settle()
	begin()
	if b.tt.HasText("用哪个 AI 来读？") || learns() != had+1 {
		t.Error("asks twice")
	}
}

// With an older Shikigami the small model sorts and finds until the user wants
// their own for it.
func TestSmallAI(t *testing.T) {
	b := within(t, demo.Normal, setAI)
	old := func() { b.alter(func(x *desk.Snapshot) { y := *x.AI; y.Sorter = nil; x.AI = &y }); b.settle() }
	old()
	b.tt = ui.NewTester(b.m.Main, 1080, 4000)
	b.settle()
	b.has(b.m.T.AI.Small, b.m.T.AI.SmallSub("Haiku"))
	b.click(b.m.T.AI.Small)
	if b.m.snap.Peek().AI.Saves {
		t.Error("still on")
	}
	old()
	b.click(b.m.T.AI.Small)
	if !b.m.snap.Peek().AI.Saves {
		t.Error("does not come back")
	}
	old()
	b.alter(func(x *desk.Snapshot) { x.AI.Small = "" })
	b.settle()
	if b.tt.HasText(b.m.T.AI.Small) {
		t.Error("offered without one")
	}
}

// Nobody writes in the place of the AI in use until the user names one, and a
// chat can be kept out of it.
func TestSpareAI(t *testing.T) {
	b := within(t, demo.Normal, setAI)
	b.tt = ui.NewTester(b.m.Main, 1080, 4000)
	b.settle()
	w := b.m.T.AI
	b.has(w.Spare, w.SpareSub, w.SpareOff)
	if dir := os.Getenv("SHOTS"); dir != "" {
		shoot(t, filepath.Join(dir, "spare.png"), b.tt.Image())
	}
	b.m.Do(desk.Action{Do: desk.UseSpare, ID: "ollama", Text: "a"})
	b.settle()
	x := b.m.snap.Peek()
	if x.AI.Spare == nil || x.AI.Spare.Name != "Ollama" {
		t.Fatal(x.AI.Spare)
	}
	b.alter(func(x *desk.Snapshot) { y := *x.AI; z := *y.Spare; z.Since = time.Now(); y.Spare = &z; x.AI = &y })
	b.settle()
	b.has(w.SpareNow("Ollama") + "\n" + w.SpareSub)
	c := find(x.Chats, func(c desk.Chat) bool { return c.Spare == "on" && len(c.Levels) > 0 })
	b.m.tuning.Set(&c)
	b.settle()
	b.has(w.SpareChat("Ollama"), w.SpareChatSub("Ollama"))
	if dir := os.Getenv("SHOTS"); dir != "" {
		shoot(t, filepath.Join(dir, "sparechat.png"), b.tt.Image())
	}
	b.click(w.SpareChat("Ollama"))
	if got := b.m.chatOf(c.ID).Spare; got != "off" {
		t.Errorf("still %q", got)
	}
	b.m.tuning.Set(nil)
	b.m.Do(desk.Action{Do: desk.UseSpare})
	b.settle()
	if b.m.snap.Peek().AI.Spare != nil {
		t.Error("cannot be taken back")
	}
	b.alter(func(x *desk.Snapshot) { y := *x.AI; y.Found = y.Found[:1]; x.AI = &y })
	b.settle()
	if b.tt.HasText(w.Spare) {
		t.Error("offered with nothing to choose")
	}
}

// What becomes of a message that a model finds a session for is the user's
// choice.
func TestSortBy(t *testing.T) {
	b := within(t, demo.Normal, setAI)
	b.tt = ui.NewTester(b.m.Main, 1080, 4000)
	b.settle()
	w := b.m.T.AI
	b.has(w.Sort, w.SortSub)
	for i, to := range sortLevels {
		if i == 0 {
			continue
		}
		b.click(w.Sorts[i])
		if got := b.m.snap.Peek().AI.Sort; got != to {
			t.Errorf("%s: %s", to, got)
		}
	}
	b.alter(func(x *desk.Snapshot) { x.AI.Sort = "" })
	b.settle()
	if b.tt.HasText(w.Sort) {
		t.Error("offered by an older Shikigami")
	}
}

func TestNoAI(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	b.m.Do(desk.Action{Do: desk.Learn, App: desk.Lark})
	b.settle()
	b.alter(func(x *desk.Snapshot) { x.AI = &desk.AI{} })
	b.settle()
	b.has(b.m.T.AI.None, b.m.T.AI.Again)
}

// A name stands wherever a text has a place for one.
func TestNamed(t *testing.T) {
	for _, tag := range words.Tags {
		w := words.For(tag)
		for _, x := range []string{w.Net.Troubles["quota"], w.Round.Because("signin"), w.Dates.Because("quota"), w.Douyin.NoDraft["start"], w.Reasons[desk.ReasonQuota]} {
			if !strings.Contains(x, "{AI}") || !strings.Contains(words.Named(x, "Pi"), "Pi") || strings.Contains(words.Named(x, ""), "{") {
				t.Errorf("%s: %q", tag, x)
			}
		}
	}
}

// One that is too old is named with its version, where that is known.
func TestOldAI(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	for _, tag := range words.Tags {
		w := words.For(tag)
		b.m.T = w
		for _, text := range []string{w.Net.Troubles["old"], w.Round.Because("old"), w.Dates.Because("old"), w.Douyin.NoDraft["old"], w.Reasons[desk.ReasonOld]} {
			b.alter(func(x *desk.Snapshot) {
				x.AI = &desk.AI{Name: "Codex", Old: &struct{ Version, Least string }{"0.165.0", "0.179.0"}}
			})
			if got := b.m.ai(text); !strings.Contains(got, "Codex") || !strings.Contains(got, "0.165.0") || !strings.Contains(got, "0.179.0") {
				t.Errorf("%s: %q", tag, got)
			}
			b.alter(func(x *desk.Snapshot) { x.AI = &desk.AI{Name: "Codex"} })
			if got := b.m.ai(text); strings.Contains(got, "{") {
				t.Errorf("%s: %q", tag, got)
			}
		}
	}
}

// TestAIShots draws the choice when SHOTS names a folder.
func TestAIShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip("SHOTS is not set")
	}
	for _, x := range []struct {
		name, lang, page string
		dark             bool
		do               func(b *bench)
	}{
		{"ai-lark", "zh-Hans", pageHome, false, func(b *bench) { b.m.Do(desk.Action{Do: desk.Learn, App: desk.Lark}) }},
		{"ai-wechat", "zh-Hans", pagePeople, true, func(b *bench) { b.m.learnWith(desk.Action{Do: desk.NoteLearn, ID: "x", Text: "on"}) }},
		{"ai-es", "es", pageHome, false, func(b *bench) { b.m.Do(desk.Action{Do: desk.Learn, App: desk.Lark}) }},
		{"ai-settings", "zh-Hans", setAI, false, func(b *bench) { b.m.unfold("ai spent") }},
		{"ai-no-key", "zh-Hans", setAI, false, func(b *bench) {
			b.alter(func(s *desk.Snapshot) {
				s.AI.On, s.AI.Name, s.AI.Found = "codex", "Codex", append(s.AI.Found, desk.FoundAI{ID: "codex", Name: "Codex", Why: "key", Lacks: "RELAY_KEY"})
			})
		}},
		{"ai-keychain-es", "es", setAI, false, func(b *bench) {
			b.alter(func(s *desk.Snapshot) {
				s.AI.On, s.AI.Name, s.AI.Found = "codex", "Codex", append(s.AI.Found, desk.FoundAI{ID: "codex", Name: "Codex", Why: "keychain"})
			})
		}},
		{"ai-settings-es", "es", setAI, false, func(b *bench) { b.m.unfold("ai spent") }},
	} {
		b := within(t, demo.Normal, x.page)
		b.d.Speak(x.lang)
		b.m.Speak(words.For(x.lang))
		b.settle()
		b.tt = ui.NewTester(b.m.Main, 1080, 760)
		b.tt.SetDark(x.dark)
		x.do(b)
		b.settle()
		if x.name == "ai-lark" {
			b.click("Ollama")
		}
		if x.page == setAI {
			b.tt = ui.NewTester(b.m.Main, 1080, 5000)
		}
		b.tt.Advance(time.Second)
		shoot(t, filepath.Join(dir, x.name+".png"), b.tt.Image())
	}
}

func TestChooseAntigravityWithoutModel(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	b.alter(func(x *desk.Snapshot) {
		x.AI.Found = append(x.AI.Found, desk.FoundAI{ID: "agy", Name: "Antigravity CLI", Ready: true})
	})
	pick := ui.NewSignal(picked{id: "claude"})
	b.tt.Close()
	b.tt = ui.NewTester(func() { b.m.chooser(pick) }, 900, 900)
	b.settle()
	b.click("Antigravity CLI")
	if x := pick.Peek(); x.id != "agy" || x.model != "" {
		t.Errorf("unexpected choice %+v", x)
	}
	b.click("Claude Code")
	if x := pick.Peek(); x.id != "claude" || x.model != "" {
		t.Errorf("stale model %+v", x)
	}
}
