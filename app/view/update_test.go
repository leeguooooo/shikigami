package view

import (
	"testing"

	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// The settings say which version of the app this is, and look for a newer one
// where the app updates itself.
func TestUpdate(t *testing.T) {
	for _, tag := range words.Tags {
		b := open(t, demo.Normal, pageHome)
		b.speak(tag)
		b.m.AppVersion = "1.2.3"
		b.m.page.Set(pageSettings)
		b.settle()
		if !b.tt.HasText("1.2.3") || b.tt.HasText(b.m.T.CheckUpdates) {
			t.Errorf("%s: a build that does not update: %q", tag, b.tt.Texts())
		}
		looked := 0
		b.m.Update = func() { looked++ }
		b.m.page.Set(pageHome)
		b.settle()
		b.m.page.Set(pageSettings)
		b.settle()
		b.click(b.m.T.CheckUpdates)
		if looked != 1 || !b.tt.HasText("1.2.3") {
			t.Errorf("%s: looked %d times: %q", tag, looked, b.tt.Texts())
		}
		if f := b.foreign(tag); tag != "zh-Hans" && len(f) > 0 {
			t.Errorf("%s: in Chinese: %q", tag, f)
		}
	}
}
