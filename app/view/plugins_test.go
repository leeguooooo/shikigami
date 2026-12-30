package view

import (
	"context"
	"errors"
	"image/png"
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

func TestPluginsAreShownWithTheirRuns(t *testing.T) {
	b := open(t, demo.Normal, pageTools)
	w, x := b.m.T.Plugins, b.m.snap.Peek().Plugins
	b.has(w.Title, x.Items[0].Name, x.Items[0].About, w.When+x.Items[0].When, w.Ready, w.Footer)
	for _, r := range x.Runs {
		b.has(r.Title, w.States[r.State])
	}
	got, err := b.d.PluginResult(t.Context(), x.Runs[1].ID)
	if err != nil {
		t.Fatal(err)
	}
	if b.tt.HasText(got.Text) {
		t.Error("the result shows before it is asked for")
	}
	b.click(w.See + " " + x.Runs[1].Title)
	b.has(w.Theirs, got.Text)
	b.click(w.Hide + " " + x.Runs[1].Title)
	if b.tt.HasText(w.Theirs) {
		t.Error("still unfolded")
	}
}

// slowReader answers each question when the test says so.
type slowReader struct{ asked chan chan error }

func (r slowReader) PluginResult(context.Context, string) (desk.PluginResult, error) {
	answer := make(chan error)
	r.asked <- answer
	err := <-answer
	return desk.PluginResult{Text: "it is done"}, err
}

func TestPluginResultOfTheLastPress(t *testing.T) {
	b := open(t, demo.Normal, pageTools)
	r, at := slowReader{make(chan chan error)}, ui.NewSignal(brought{})
	b.m.readResult(r, "a", at)
	first := <-r.asked
	at.Set(brought{})
	b.m.readResult(r, "a", at)
	last := <-r.asked
	first <- errors.New("gone")
	b.settle()
	if x := at.Peek(); x.run != "a" || x.read {
		t.Fatalf("the answer to an earlier press counted: %+v", x)
	}
	last <- nil
	b.settle()
	if x := at.Peek(); !x.read || x.Text != "it is done" {
		t.Fatalf("%+v", x)
	}
}

func TestPluginResultThatIsGoneFolds(t *testing.T) {
	b := open(t, demo.Normal, pageTools)
	w, x := b.m.T.Plugins, b.m.snap.Peek().Plugins
	b.click(w.See + " " + x.Runs[1].Title)
	b.has(w.Theirs)
	b.alter(func(s *desk.Snapshot) {
		s.Plugins = &desk.Plugins{Items: x.Items, Runs: []desk.PluginRun{{ID: x.Runs[1].ID, State: "damaged"}}}
	})
	if b.tt.HasText(w.Theirs) {
		t.Error("still unfolded, with nothing to fold it")
	}
}

func TestPluginsThatCannotRun(t *testing.T) {
	b := open(t, demo.Normal, pageTools)
	w := b.m.T.Plugins
	b.alter(func(x *desk.Snapshot) {
		x.Plugins = &desk.Plugins{Items: []desk.Plugin{{Name: "crew", Path: "/opt/crew"}}, Runs: []desk.PluginRun{{ID: "0a0b0c0d", State: "damaged", At: time.Now()}}}
	})
	b.has(w.Off, w.OffSub, "/opt/crew", w.Damaged, w.States["damaged"])
	if b.tt.HasText(w.Ready) {
		t.Error("said to be ready")
	}
	b.alter(func(x *desk.Snapshot) { x.Plugins = &desk.Plugins{Broken: true} })
	b.has(w.Broken)
	if b.tt.HasText(w.NoRuns) {
		t.Error("says that nothing ran, which it cannot know")
	}
}

func TestNoPluginNothingShown(t *testing.T) {
	b := open(t, demo.Normal, pageTools)
	b.alter(func(x *desk.Snapshot) { x.Plugins = nil })
	if w := b.m.T.Plugins; b.tt.HasText(w.Title) || b.tt.HasText(w.Footer) {
		t.Errorf("%q", b.tt.Texts())
	}
}

func TestPluginWords(t *testing.T) {
	for _, tag := range words.Tags {
		for state := range runTones {
			if words.For(tag).Plugins.States[state] == "" {
				t.Error(tag, state)
			}
		}
	}
}

// PLUGIN_SHOTS=dir draws the end of the page, to look at.
func TestPluginShots(t *testing.T) {
	dir := os.Getenv("PLUGIN_SHOTS")
	if dir == "" {
		t.Skip()
	}
	for _, lang := range words.Tags {
		for _, dark := range []bool{false, true} {
			b := open(t, demo.Normal, pageTools)
			b.d.Speak(lang)
			b.m.Speak(words.For(lang))
			b.settle()
			b.tt.Close()
			b.tt = ui.NewTester(b.m.Main, 1020, 2300)
			b.tt.SetDark(dark)
			b.tt.SetScale(2)
			b.settle()
			b.click(b.m.T.Plugins.See + " " + b.m.snap.Peek().Plugins.Runs[1].Title)
			if dark {
				b.alter(func(x *desk.Snapshot) {
					p := *x.Plugins
					p.Items = append(p.Items[:1:1], desk.Plugin{Name: "batch", Path: "/Users/demo/code/batch"})
					x.Plugins = &p
				})
			}
			b.tt.Advance(2 * time.Second)
			f, err := os.Create(filepath.Join(dir, strings.Join([]string{"plugins", lang, map[bool]string{false: "light", true: "dark"}[dark]}, "-")+".png"))
			if err != nil {
				t.Fatal(err)
			}
			if err := png.Encode(f, b.tt.Image()); err != nil {
				t.Fatal(err)
			}
			_ = f.Close()
		}
	}
}
