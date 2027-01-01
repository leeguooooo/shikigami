package view

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// Who replies, who sorts and who stands in are three choices beside each
// other, each with what its model is good for.
func TestPicksModels(t *testing.T) {
	b := within(t, demo.Normal, setAI)
	b.tt = ui.NewTester(b.m.Main, 1080, 4000)
	b.settle()
	w := b.m.T.AI
	b.has(w.Setting, w.Tidy, w.Spare, w.Own("Claude Code", "Opus 5.6"), w.Auto("Haiku"))
	ai := func() *desk.AI { return b.m.snap.Peek().AI }
	b.m.Do(desk.Action{Do: desk.UseAI, ID: "claude", Text: "fable"})
	b.settle()
	b.has(dotted("Fable 5.2", w.Kinds["top"]))
	b.m.Do(desk.Action{Do: desk.SortWith, ID: "claude", Text: desk.OwnModel})
	b.settle()
	b.has(w.Same)
	b.m.Do(desk.Action{Do: desk.SortWith, ID: "ollama", Text: "gemma3:12b"})
	b.settle()
	b.has("gemma3:12b")
	if x := ai(); x.Model != "fable" || x.Sorter.ID != "ollama" || x.Sorter.Own {
		t.Error(x.Model, x.Sorter)
	}
	b.alter(func(x *desk.Snapshot) {
		y := *x.AI
		y.Refused = []struct{ Name, Model string }{{"Claude Code", "Fable 5.2"}}
		x.AI = &y
	})
	b.settle()
	b.has(w.Refused("Claude Code", "Fable 5.2"))
}

// A program that lists no models has nothing to choose, and one that is not
// found any more still has a name.
func TestModelsOf(t *testing.T) {
	b := open(t, demo.Normal, setAI)
	x := &desk.AI{On: "codex", Name: "Codex", Found: []desk.FoundAI{{ID: "codex", Name: "Codex", Ready: true}, {ID: "ollama", Name: "Ollama", Ready: true, Models: []string{"a"}}}, Sorter: &desk.SorterAI{ID: "codex", Name: "Codex"}}
	if ids, _ := b.m.modelsOf(x, "codex", "", false); len(ids) != 1 {
		t.Error(ids)
	}
	if got := sorting(x); got != desk.OwnModel {
		t.Error(got)
	}
	if ids, name := b.m.modelsOf(x, "ollama", "gone", true); len(ids) != 2 || name("gone") != "gone" {
		t.Error(ids)
	}
	x.Spare = &desk.SpareAI{ID: "pi", Name: "Pi"}
	if nameOf(x, "pi") != "Pi" {
		t.Error(nameOf(x, "pi"))
	}
}

// stopped has WeChat stand still for want of the AI.
func (b *bench) stoppedFor(why string, goes bool) {
	until := time.Now().Add(50 * time.Hour)
	b.alter(func(x *desk.Snapshot) {
		n := *x.Net
		r := desk.Reading{App: desk.WeChat, On: true, State: "wait", Why: why, Next: until, Of: "people", Done: 52, Total: 89, Left: 41, Goes: goes, Spare: 3, Until: until, Since: "2026-03-27"}
		if !goes {
			r.Spare = 0
		}
		n.Readings = []desk.Reading{r}
		x.Net = &n
	})
	b.settle()
}

// Reading that stopped to leave the rest of the allowance can always go on,
// with the same AI or another one.
func TestReadsOn(t *testing.T) {
	at := func(why string, goes bool) *bench {
		b := open(t, demo.Normal, pagePeople)
		b.m.toLearning()
		b.stoppedFor(why, goes)
		return b
	}
	wechat := func(b *bench) desk.Reading {
		return find(b.m.web().Readings, func(r desk.Reading) bool { return r.App == desk.WeChat })
	}
	b := at("spare", true)
	l := b.m.T.Learn
	b.has(l.Else, dotted(l.Takes(41), l.All(3, b.m.at(b.m.web().Readings[0].Until))))
	b.click(l.GoOn)
	if r := wechat(b); r.State != "read" || r.Left != 0 {
		t.Error(r)
	}
	b = at("used", false)
	b.has(l.Else)
	if b.tt.HasText(l.GoOn) {
		t.Error("goes on with nothing")
	}
	b.click(l.Else)
	b.has(l.Whom, l.WhomSub)
	b.click(b.m.T.Cancel)
	if r := wechat(b); r.State != "wait" {
		t.Error("went on after a no")
	}
	b.click(l.Else)
	b.click(l.Go)
	if r := wechat(b); r.State != "read" || b.m.swapping.Peek() != nil {
		t.Error(r)
	}
	if x := b.m.snap.Peek().AI; x.Sorter.ID != "ollama" || x.On != "claude" {
		t.Error("the one that stopped again", x.Sorter, x.On)
	}
}

func TestModelShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip()
	}
	for _, lang := range []string{"zh-Hans", "en", "ja", "es"} {
		b := within(t, demo.Normal, setAI)
		b.d.Speak(lang)
		b.m.Speak(words.For(lang))
		b.settle()
		b.m.Do(desk.Action{Do: desk.UseSpare, ID: "ollama", Text: "qwen3:14b"})
		b.settle()
		b.tt = ui.NewTester(b.m.Main, 1000, 760)
		b.settleFor(time.Second)
		shoot(t, filepath.Join(dir, "models-"+lang+".png"), b.tt.Image())

		b = open(t, demo.Normal, pagePeople)
		b.d.Speak(lang)
		b.m.Speak(words.For(lang))
		b.settle()
		b.m.toLearning()
		b.tt = ui.NewTester(b.m.Main, 1000, 620)
		b.stoppedFor("spare", true)
		b.settleFor(time.Second)
		shoot(t, filepath.Join(dir, "readon-"+lang+".png"), b.tt.Image())
		b.click(b.m.T.Learn.Else)
		b.settleFor(time.Second)
		shoot(t, filepath.Join(dir, "swap-"+lang+".png"), b.tt.Image())
	}
}
