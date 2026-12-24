package view

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/pair"
	"github.com/leeguooooo/shikigami/app/words"
)

// phone opens the app as a phone shows it.
func phone(t *testing.T, scene demo.Scene, page, tag string, r Remote) *bench {
	d, h, st, n, sm := display, heading, strong, normal, small
	ForPhone()
	t.Cleanup(func() {
		onPhone = false
		display, heading, strong, normal, small = d, h, st, n, sm
	})
	b := &bench{T: t, d: demo.New(scene, tag), todo: make(chan func(), 64)}
	b.d.Delay = 0
	b.m = NewModel(b.d, words.For(tag), func(fn func()) { b.todo <- fn })
	b.m.page.Set(page)
	if r.Mac == nil {
		r.Mac = func() string { return "Studio" }
	}
	b.tt = ui.NewTester(func() { b.m.Phone(r) }, 390, 844)
	b.m.Start()
	t.Cleanup(func() { b.m.Stop(); b.tt.Close() })
	b.settle()
	return b
}

func TestPhonePages(t *testing.T) {
	for _, tag := range words.Tags {
		for _, scene := range demo.Scenes {
			for _, page := range phonePages {
				t.Run(tag+"/"+string(scene)+"/"+page, func(t *testing.T) {
					b := phone(t, scene, page, tag, Remote{})
					if u := b.tt.Untracked(); len(u) > 0 {
						t.Errorf("read once and never again: %v", u)
					}
					if tag != "zh-Hans" {
						if f := b.foreign(tag); len(f) > 0 {
							t.Errorf("in Chinese: %q", f)
						}
					}
				})
			}
		}
	}
}

func TestPhoneSwitches(t *testing.T) {
	b := phone(t, demo.Normal, pageHome, "zh-Hans", Remote{})
	b.click("全部暂停")
	if !b.m.snap.Peek().Paused {
		t.Fatal("not paused")
	}
	b.click("同意…")
	b.click("同意")
	if n := len(b.m.snap.Peek().Asks); n != 1 {
		t.Fatalf("%d requests left", n)
	}
	b.click("对话")
	b.click("接管 林知夏")
	if b.state("c1") != desk.Held {
		t.Fatal(b.state("c1"))
	}
}

const aLink = "shikigami-pair:tcomFwWCCcjS5nKNqAod034nWoJZW0LZqDhhC8U_dKdnDRYQ8uNGFpGQEu"

func TestJoin(t *testing.T) {
	var found func(string)
	stopped, changed := 0, 0
	answer := make(chan error)
	b := phone(t, demo.Normal, pageHome, "zh-Hans", Remote{
		Scan: func(fn func(string)) (show, stop func(), err error) {
			found = fn
			return func() {}, func() { stopped++ }, nil
		},
		Pair: func(_ context.Context, link string, code func(string)) error {
			code("123456")
			return <-answer
		},
		Changed: func() { changed++ },
	})
	b.m.fault.Set(desk.Unpaired)
	b.m.phase.Set(failed)
	b.settle()
	b.click("扫码")
	found("https://example.com")
	b.settle()
	if stopped != 0 {
		t.Fatal("took another code for ours")
	}
	found(aLink)
	b.settle()
	if stopped != 1 || !b.tt.HasText("123 456") {
		t.Fatalf("stopped %d, shown: %q", stopped, b.tt.Texts())
	}
	answer <- pair.ErrRefused
	b.settle()
	if changed != 0 || !b.tt.HasText(b.m.T.TurnedAway) {
		t.Fatalf("turned away: %q", b.tt.Texts())
	}
	b.click("扫码")
	found(aLink)
	b.settle()
	answer <- nil
	b.settle()
	if changed != 1 {
		t.Error("did not connect after pairing")
	}
}

// A link that was tapped outside pairs without another step, also when it is
// what starts the app.
func TestInvited(t *testing.T) {
	for _, early := range []bool{true, false} {
		asked := make(chan string, 4)
		b := phone(t, demo.Normal, pageHome, "zh-Hans", Remote{Pair: func(ctx context.Context, link string, code func(string)) error {
			asked <- link
			code("123456")
			<-ctx.Done()
			return ctx.Err()
		}})
		b.m.phase.Set(loading)
		b.settle()
		if early {
			b.m.Invite(aLink)
			b.settle()
		}
		b.m.fault.Set(desk.Unpaired)
		b.m.phase.Set(failed)
		b.settle()
		if !early {
			b.m.Invite(aLink)
			b.settle()
		}
		b.settle()
		if !b.tt.HasText("123 456") || len(asked) != 1 || <-asked != aLink {
			t.Fatalf("early %v, shown: %q", early, b.tt.Texts())
		}
	}
	b := phone(t, demo.Normal, pageHome, "zh-Hans", Remote{Pair: func(context.Context, string, func(string)) error { t.Error("paired again"); return nil }})
	b.m.Invite(aLink)
	b.settle()
	if !b.tt.HasText(b.m.T.AlreadyPaired("Studio")) {
		t.Errorf("already paired, shown: %q", b.tt.Texts())
	}
}

func TestNoCamera(t *testing.T) {
	b := phone(t, demo.Normal, pageHome, "en", Remote{Scan: func(func(string)) (func(), func(), error) { return nil, nil, errors.New("no") }})
	b.m.fault.Set(desk.Unpaired)
	b.m.phase.Set(failed)
	b.settle()
	b.click("Scan")
	if !b.tt.HasText(b.m.T.NoCamera) {
		t.Errorf("shown: %q", b.tt.Texts())
	}
}

type phones struct {
	mu       sync.Mutex
	now      pair.Status
	m        *Model
	answered []bool
	closed   int
	removed  string
}

func (p *phones) set(x pair.Status) {
	p.mu.Lock()
	p.now = x
	p.mu.Unlock()
	p.m.Linked()
}

func (p *phones) Status() pair.Status {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.now
}

func (p *phones) OpenLink(context.Context) error {
	p.set(pair.Status{Link: aLink})
	return nil
}

func (p *phones) CloseLink() {
	p.mu.Lock()
	p.closed++
	p.now.Link, p.now.Asking = "", nil
	p.mu.Unlock()
	p.m.Linked()
}

func (p *phones) Answer(_ string, yes bool) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.answered = append(p.answered, yes)
	return nil
}

func (p *phones) Remove(key string) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.removed = key
	return nil
}
