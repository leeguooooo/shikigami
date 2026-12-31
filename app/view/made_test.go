package view

import (
	"slices"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/credits"
	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// unrolled shows the settings down to their end without scrolling.
func unrolled(t *testing.T) *bench {
	b := open(t, demo.Normal, pageSettings)
	b.tt.Close()
	b.tt = ui.NewTester(b.m.Main, 1080, 9000)
	b.settle()
	return b
}

func TestMadeWith(t *testing.T) {
	b := unrolled(t)
	var went []string
	b.m.Browse = func(page string) error { went = append(went, page); return nil }
	w := b.m.T.Made
	b.click(w.Title)
	b.has("ocs (Open Cross Session)", "0.9.4", "Claude Code", w.Absent, w.Here, w.Ours, w.Others)
	if b.tt.HasText("Codex") || b.tt.HasText("Ollama") {
		t.Error("an AI that is not in use")
	}
	b.click("wechat-use")
	if !slices.Equal(went, []string{"https://github.com/leeguooooo/wechat-use"}) {
		t.Error(went)
	}
	p := credits.Packages()[0]
	b.click(w.BuiltN(len(credits.Packages())))
	b.has(p.Name, credits.Packages()[1].Name)
	b.m.madeFind.Set("LGPL")
	b.settle()
	b.has("JavaScriptCore (WebKit)", w.BuiltN(1))
	b.m.madeFind.Set("no such package")
	b.settle()
	b.has(b.m.T.NoMatch)
	b.m.madeFind.Set(strings.ToUpper(p.Name))
	b.settle()
	b.click(p.Key())
	b.has(p.Key(), p.Licence)
	b.click(w.Page)
	if went[len(went)-1] != p.URL {
		t.Error(went)
	}
	b.click(w.Back)
	b.has(p.Name, w.BuiltN(1))
	b.click(w.Back)
	b.click(w.Back)
	b.has(b.m.T.Privacy)
}

// An older Shikigami says nothing of what is there, and then neither does the
// page. The licences need nobody.
func TestMadeWithOldService(t *testing.T) {
	b := unrolled(t)
	b.alter(func(s *desk.Snapshot) { s.Made = nil })
	b.click(b.m.T.Made.Title)
	if b.tt.HasText(b.m.T.Made.Absent) {
		t.Error("says that something is not installed, and does not know")
	}
	b.has("lark-cli")
	b.click(b.m.T.Made.BuiltN(len(credits.Packages())))
	b.has(credits.Packages()[0].Name)
}

func TestMadeWithEverywhere(t *testing.T) {
	for _, tag := range words.Tags {
		b := phone(t, demo.Normal, pageSettings, tag, Remote{})
		b.click(b.m.T.Made.Title)
		b.has("lark-cli")
		if b.tt.HasText(b.m.T.Made.OpenTools) {
			t.Error("a phone has no page of tools")
		}
		if u := b.tt.Untracked(); len(u) > 0 {
			t.Errorf("read once and never again: %v", u)
		}
		if tag != "zh-Hans" {
			if f := b.foreign(tag); len(f) > 0 {
				t.Errorf("in Chinese: %q", f)
			}
		}
		b.m.madeOn.Set(madeInside)
		b.settle()
		b.has(credits.Packages()[0].Name)
		if u := b.tt.Untracked(); len(u) > 0 {
			t.Errorf("read once and never again: %v", u)
		}
	}
	for _, w := range credits.Works() {
		for _, tag := range words.Tags {
			if w.Says(tag) == "" {
				t.Errorf("%s says nothing in %s", w.ID, tag)
			}
		}
	}
}
