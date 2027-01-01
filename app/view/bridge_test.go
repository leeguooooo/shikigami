package view

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
)

// bridged is the service of this Mac, with a Rex that does as it is told to.
type bridged struct {
	*demo.Service
	mu    sync.Mutex
	why   error
	shown []desk.FarTab
}

func (r *bridged) Do(ctx context.Context, a desk.Action) (*desk.Question, error) {
	if a.Do != desk.ShowFarTab {
		return r.Service.Do(ctx, a)
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	var x desk.FarTab
	_ = json.Unmarshal([]byte(a.Text), &x)
	r.shown = append(r.shown, x)
	if x.Join != "" {
		return nil, nil
	}
	return nil, r.why
}

func (r *bridged) set(why error) { r.mu.Lock(); r.why = why; r.mu.Unlock() }
func (r *bridged) tabs() []desk.FarTab {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]desk.FarTab(nil), r.shown...)
}

func bridging(t *testing.T, tag string, again time.Duration) (*bench, *Model, *fenced, *bridged) {
	t.Helper()
	was := bridgeAgain
	bridgeAgain = again
	t.Cleanup(func() { bridgeAgain = was })
	b, m, f := whole(t, tag, demo.Normal)
	r := &bridged{Service: demo.New(demo.Normal, tag)}
	b.m.svc = r
	return b, m, f, r
}

// A session of another Mac shows in the Rex of this one, from every page that
// has a way to it, and this Mac is asked only for the tab.
func TestSessionThere(t *testing.T) {
	b, m, f, r := bridging(t, "zh-Hans", time.Hour)
	m.Do(desk.Action{Do: desk.Open, ID: "s1"})
	b.settle()
	if got := r.tabs(); len(got) != 1 || got[0].Session != "s1" || got[0].Join != "" {
		t.Fatalf("shown %v", got)
	}
	if b.m.bridge.Peek() != nil || len(f.refused) > 0 {
		t.Errorf("in the way: %v, refused %v", b.m.bridge.Peek(), f.refused)
	}
	m.Go(pageHome)
	b.settle()
	b.press(b.m.T.OpenSession)
	if len(r.tabs()) != 2 {
		t.Error("the Overview has no way to it")
	}
	// In another terminal: which one, and on which Mac.
	f.open = &desk.Elsewhere{App: "Ghostty", TTY: "ttys001"}
	m.Do(desk.Action{Do: desk.Open, ID: "s1"})
	b.settle()
	b.has(b.m.T.Macs.InThat("Studio", "Ghostty"))
	if len(r.tabs()) != 2 {
		t.Error("shown all the same")
	}
}

// What is in the way is said with something to press, in every language, and
// the tab opens by itself once that is done.
func TestBridge(t *testing.T) {
	for _, tag := range []string{"zh-Hans", "en", "ja", "es"} {
		b, m, _, r := bridging(t, tag, time.Hour)
		w := b.m.T.Macs
		link := ""
		openLink = func(url string) { link = url }
		for _, x := range []struct {
			why         desk.NoBridge
			title, body string
		}{
			{desk.NoBridge{Why: "blocked"}, w.RexShut, w.RexShutSub},
			{desk.NoBridge{Why: "apart"}, w.RexApart("Studio"), w.RexApartSub("Studio")},
		} {
			r.set(&x.why)
			link = ""
			m.Do(desk.Action{Do: desk.Open, ID: "s1"})
			b.settle()
			b.has(x.title, x.body)
			if dir := os.Getenv("SHOTS"); dir != "" {
				shoot(t, dir+"/bridge-"+x.why.Why+"-"+tag+".png", b.tt.Image())
			}
			b.click(w.RexSettings)
			if link != rexSettings {
				t.Errorf("opened %q", link)
			}
			b.click(b.m.T.Cancel)
			if b.m.bridge.Peek() != nil {
				t.Error("still there")
			}
		}
		// Nothing is added to Rex without the user's yes.
		r.set(&desk.NoBridge{Why: "apart", Can: true})
		m.Do(desk.Action{Do: desk.Open, ID: "s1"})
		b.settle()
		b.has(w.RexApart("Studio"), w.RexJoinSub("Studio"))
		if dir := os.Getenv("SHOTS"); dir != "" {
			shoot(t, dir+"/bridge-join-"+tag+".png", b.tt.Image())
		}
		for _, x := range r.tabs() {
			if x.Join != "" {
				t.Fatalf("joined unasked: %v", x)
			}
		}
		b.click(w.RexJoin)
		if got := r.tabs(); got[len(got)-1].Join != "Studio" || b.m.bridge.Peek() != nil {
			t.Errorf("%v, %v", got[len(got)-1], b.m.bridge.Peek())
		}
		for why, text := range map[string]string{"norex": w.NoRexHere("Studio"), "unsure": w.RexUnsure} {
			r.set(&desk.NoBridge{Why: why})
			m.Do(desk.Action{Do: desk.Open, ID: "s1"})
			b.settle()
			b.has(text)
			if b.m.bridge.Peek() != nil {
				t.Errorf("%s leaves a window", why)
			}
		}
	}
}

func TestBridgeGoesOn(t *testing.T) {
	b, m, _, r := bridging(t, "zh-Hans", 400*time.Millisecond) // longer than settle takes for quiet
	r.set(&desk.NoBridge{Why: "blocked"})
	m.Do(desk.Action{Do: desk.Open, ID: "s1"})
	b.settle()
	r.set(nil)
	for i := 0; i < 50 && b.m.bridge.Peek() != nil; i++ {
		time.Sleep(100 * time.Millisecond)
		b.settle()
	}
	if b.m.bridge.Peek() != nil || strings.Contains(strings.Join(b.tt.Texts(), "\n"), b.m.T.Macs.RexShut) {
		t.Error("it does not go on by itself")
	}
}
