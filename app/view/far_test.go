package view

import (
	"context"
	"fmt"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/pair"
	"github.com/leeguooooo/shikigami/app/words"
)

// fenced is the service of another Mac as it answers through pair.Host.
type fenced struct {
	*demo.Service
	mu      sync.Mutex
	refused []string
	passed  []string
	open    error // what comes of opening a session; else its tab
}

func (f *fenced) may(a desk.Action) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if !pair.MayDo(string(a.Do)) {
		f.refused = append(f.refused, string(a.Do))
		return desk.ErrReadOnly
	}
	f.passed = append(f.passed, string(a.Do))
	return nil
}

func (f *fenced) Do(ctx context.Context, a desk.Action) (*desk.Question, error) {
	if err := f.may(a); err != nil {
		return nil, err
	}
	if a.Do == desk.OpenChat {
		return nil, &desk.ChatPage{Page: "lark://" + a.ID}
	}
	if a.Do == desk.Open || a.Do == desk.OpenSession {
		if f.open != nil {
			return nil, f.open
		}
		return nil, &desk.FarTab{Server: "run", Session: a.ID, Window: "w"}
	}
	return f.Service.Do(ctx, a)
}

func (f *fenced) Give(ctx context.Context, a desk.Action) (desk.Gave, error) {
	if err := f.may(a); err != nil {
		return desk.Gave{}, err
	}
	return f.Service.Give(ctx, a)
}

func (f *fenced) Note(ctx context.Context, a desk.Action) (desk.Noted, error) {
	if err := f.may(a); err != nil {
		return desk.Noted{}, err
	}
	return f.Service.Note(ctx, a)
}

func (f *fenced) join() error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.refused = append(f.refused, "join")
	return desk.ErrReadOnly
}

func (f *fenced) Where(context.Context, desk.App) (desk.Place, error) { return desk.Place{}, f.join() }
func (f *fenced) Join(context.Context, desk.App, string, string) (desk.Joined, error) {
	return desk.Joined{}, f.join()
}
func (f *fenced) Part(context.Context, desk.App) (desk.Joined, error) { return desk.Joined{}, f.join() }

// whole looks at another Mac that lets this one do everything.
func whole(t *testing.T, tag string, scene demo.Scene) (*bench, *Model, *fenced) {
	t.Helper()
	b, x := several(t, demo.Empty, tag, scene)
	was := openLink
	openLink = func(string) {}
	t.Cleanup(func() { openLink = was })
	f := &fenced{Service: x.there["a"]}
	b.m.Reach = func(string) (desk.Service, func()) { return f, func() {} }
	far := b.m.fars["a"]
	far.rest()
	_ = x.edit(func() { x.list[0].Scope, x.list[0].Most = pair.Everything, pair.Everything })
	b.settle()
	far.start()
	b.m.see("a")
	b.settle()
	return b, far.m, f
}

// notThere are the pages that another Mac does not show, each with its reason.
// A new page either shows there or gets a line here.
var notThere = map[string]string{}

func TestEveryPageThere(t *testing.T) {
	for _, tag := range words.Tags {
		b, m, f := whole(t, tag, demo.Normal)
		here := open(t, demo.Normal, pageHome).m
		for _, p := range ui.Untrack(here.Places) {
			has := slices.ContainsFunc(ui.Untrack(m.Places), func(q Place) bool { return q.ID == p.ID })
			if _, no := notThere[p.ID]; has == no {
				t.Errorf("%s: there %v, left out %v", p.ID, has, no)
			}
			if !has {
				continue
			}
			m.Go(p.ID)
			b.settle()
			b.has(b.m.T.Macs.Looking("Studio"))
			if len(f.refused) > 0 {
				t.Errorf("%s: opened, it asks for %v", p.ID, f.refused)
			}
			if n := len(b.tt.Texts()); n < 25 {
				t.Errorf("%s is empty: %q", p.ID, b.tt.Texts())
			}
			if u := b.tt.Untracked(); len(u) > 0 {
				t.Errorf("%s: read once and never again: %v", p.ID, u)
			}
			if f := b.foreign(tag); tag != "zh-Hans" && len(f) > 0 {
				t.Errorf("%s in Chinese: %q", p.ID, f)
			}
			if dir := os.Getenv("SHIKIGAMI_MACS_SHOTS"); dir != "" {
				if p.ID == pageSettings {
					b.tt.Resize(1080, 4300)
				}
				for _, dark := range []bool{false, true} {
					b.tt.SetDark(dark)
					b.tt.Frame()
					shoot(t, fmt.Sprintf("%s/whole-%s-%s-%v.png", dir, tag, p.ID, dark), b.tt.Image())
				}
				b.tt.SetDark(false)
			}
		}
	}
}

// The settings of another Mac are all there but for what belongs to its screen,
// and a change made here gets there. What takes a file or signs in says where.
func TestSettingsThere(t *testing.T) {
	b, m, f := whole(t, "zh-Hans", demo.Normal)
	m.Go(pageSettings)
	b.settle()
	w := m.T
	b.has(w.Macs.Elsewhere2)
	var all []string
	for _, x := range shelves() {
		if m.has(x.id) {
			m.enter(x.id)
			b.settle()
			all = append(all, b.tt.Texts()...)
		}
	}
	for _, yes := range []string{w.TrustAll, w.Fit.Lead, w.Backup.Title} {
		if !slices.Contains(all, yes) {
			t.Errorf("%q is missing", yes)
		}
	}
	for _, no := range []string{w.Appearance, w.Permits.About[Calendar], w.Notify.Stay, w.Notify.Try, w.Macs.LetSub, w.Support.Title} {
		if slices.Contains(all, no) {
			t.Errorf("%q is about the screen in front of the user", no)
		}
	}
	f.passed = nil
	m.Do(desk.Action{Do: desk.TrustAll})
	b.settle()
	if !slices.Contains(f.passed, "trustall") || len(f.refused) > 0 {
		t.Errorf("passed %v, refused %v", f.passed, f.refused)
	}
	m.question.Set(nil)
	asked := false
	was := copyFrom
	copyFrom = func(string, string) string { asked = true; return "" }
	defer func() { copyFrom = was }()
	m.openCopy()
	b.settle()
	if asked {
		t.Error("chooses a file of this Mac for the other")
	}
	b.has(w.Macs.OnThat("Studio"))
}

// A chat of another Mac opens on the one in front of the user, where its app has
// an address for one.
func TestChatThere(t *testing.T) {
	b, m, _ := whole(t, "zh-Hans", demo.Normal)
	got := ""
	openLink = func(page string) { got = page }
	m.Do(desk.Action{Do: desk.OpenChat, ID: "oc_x", App: desk.Lark})
	b.settle()
	if got != "lark://oc_x" {
		t.Errorf("opened %q", got)
	}
	if !m.chatOpens(desk.Lark) || m.chatOpens(desk.WeChat) || !b.m.chatOpens(desk.WeChat) {
		t.Error("what opens where?")
	}
}

// TestEveryButtonThere presses everything on every page of another Mac and
// writes down what came of it. It takes minutes, so only when asked for.
func TestEveryButtonThere(t *testing.T) {
	to := os.Getenv("SHIKIGAMI_FAR_TABLE")
	if to == "" {
		t.Skip("SHIKIGAMI_FAR_TABLE is not set")
	}
	// What waited for this Mac left the process unable to go on, so the next one
	// takes up from what is written there.
	var out strings.Builder
	had, _ := os.ReadFile(to)
	out.Write(had)
	write := func() {
		if err := os.WriteFile(to, []byte(out.String()), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	// A page, and what is pressed to get further into it.
	for _, at := range strings.Split(os.Getenv("SHIKIGAMI_FAR_PAGE"), ",") {
		page, inside, _ := strings.Cut(at, ">")
		done := map[string]bool{}
		for _, row := range strings.Split(string(had), "\n") {
			if x := strings.Split(row, "\t"); len(x) > 1 && x[0] == at {
				done[x[1]] = true
			}
		}
		for {
			b, m, f := whole(t, "zh-Hans", demo.Normal)
			b.tt.Resize(1300, 4200)
			m.Go(page)
			b.settle()
			outer := map[string]bool{}
			if inside != "" {
				for _, a := range b.tt.AccessAll() {
					outer[a.Name] = true
				}
				b.press(inside)
			}
			var next ui.AccessInfo
			for _, a := range b.tt.AccessAll() {
				if a.Name != "" && a.Bounds.X > sidebarWidth && a.Bounds.W > 0 && slices.Contains(controls, a.Role) && !done[a.Name] && !outer[a.Name] && !a.Disabled {
					next, done[a.Name] = a, true
					break
				}
			}
			if next.Name == "" {
				b.tt.Close()
				break
			}
			look := func() string { return fmt.Sprint(b.tt.Texts(), b.tt.AccessAll()) }
			before := look()
			f.passed, f.refused = nil, nil
			pressed := make(chan bool)
			go func() { b.pressAt(next); close(pressed) }()
			select {
			case <-pressed:
			case <-time.After(20 * time.Second):
				// The clipboard, a page in the browser or a file: a test has no app
				// that could do that, and it waits for good.
				fmt.Fprintf(&out, "%s\t%s\topens on this Mac\t%v %v\n", at, next.Name, f.passed, f.refused)
				write()
				t.Fatal("go on")
			}
			how := "works"
			switch {
			case b.tt.HasText(b.m.T.Macs.OnThat("Studio")):
				how = "says where"
			case len(f.refused) > 0:
				how = "REFUSED IN SILENCE"
			case before == look() && len(f.passed) == 0:
				how = "NOTHING"
			}
			fmt.Fprintf(&out, "%s\t%s\t%s\t%v %v\n", at, next.Name, how, f.passed, f.refused)
		}
	}
	write()
}

// press clicks the control that assistive technology calls by that name.
func (b *bench) press(name string) {
	b.Helper()
	all := b.tt.AccessAll()
	for _, a := range all {
		if a.Name == name && a.Bounds.W > 0 && a.Bounds.X > sidebarWidth && slices.Contains(controls, a.Role) {
			b.pressAt(a)
			return
		}
	}
	for _, a := range all {
		if strings.Contains(a.Name, name) {
			b.Logf("%v %q %v", a.Role, a.Name, a.Bounds)
		}
	}
	b.Fatalf("no %q", name)
}

func (b *bench) pressAt(a ui.AccessInfo) {
	b.tt.ClickAt(ui.Point{X: a.Bounds.X + a.Bounds.W/2, Y: a.Bounds.Y + a.Bounds.H/2})
	b.settle()
}

var controls = []ui.AccessRole{ui.RoleButton, ui.RoleSwitch, ui.RoleCheckBox, ui.RoleRadio, ui.RoleTab, ui.RoleLink}
