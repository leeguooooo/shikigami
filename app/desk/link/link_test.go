package link

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// TestMain lets this program also play shikigami, as FAKE says.
func TestMain(m *testing.M) {
	if kind := os.Getenv("FAKE"); kind != "" {
		fake(kind)
		return
	}
	os.Exit(m.Run())
}

func fake(kind string) {
	args := strings.Join(os.Args[1:], " ")
	file := os.Getenv("FAKE_FILE")
	switch args {
	case "--version":
		if kind == "broken" {
			os.Exit(1)
		}
		return
	case "upgrade":
		_ = os.WriteFile(file, nil, 0o600)
		return
	case "lark oncall app":
	default:
		os.Exit(3)
	}
	if kind == "old" {
		if _, err := os.Stat(file); err != nil {
			os.Exit(2)
		}
	}
	if kind == "broken" {
		os.Exit(1)
	}
	say := func(format string, a ...any) { fmt.Printf(format+"\n", a...) }
	in := bufio.NewScanner(os.Stdin)
	for in.Scan() {
		var m struct {
			ID       int
			Do       string
			Protocol int
			Question string
			Query    string
			Locale   string
			Act      map[string]string
		}
		_ = json.Unmarshal(in.Bytes(), &m)
		switch m.Do {
		case "hello":
			if kind == "phone" && strings.Contains(in.Text(), `"phones":true`) {
				say(`{"id":%d,"ok":{"protocol":1,"can":["pause"]}}`, m.ID)
				say(`{"event":"phone","want":true}`)
				continue
			}
			if kind == "language" {
				say(`{"id":%d,"ok":{"protocol":1,"can":["chat"]}}`, m.ID)
				say(`{"event":"state","state":{"version":%q}}`, m.Locale)
				continue
			}
			switch kind {
			case "newer":
				say(`{"id":%d,"error":"protocol","message":"This is protocol 9"}`, m.ID)
				continue
			case "readonly":
				say(`{"id":%d,"ok":{"protocol":1,"can":["chat","session","open"]}}`, m.ID)
			default:
				say(`{"id":%d,"ok":{"protocol":%d,"can":["chat","pause"]}}`, m.ID, m.Protocol)
			}
			say("not a message")
			if kind == "setup" {
				say(`{"event":"state","state":{"version":"1.2.3","fault":"setup"}}`)
				continue
			}
			say(`{"event":"state","state":{"version":"1.2.3","fault":"","healthy":-1,"weChatAll":true,"started":"2026-01-02T03:04:05Z","chats":[{"id":"c1","name":"小林","app":"lark","scope":"person","state":"stuck","reason":"limit","session":"closed","last":"2026-01-02T03:04:05Z"}],"trusts":[{"id":"g","name":"群","app":"wechat","group":true}]}}`)
		case "act":
			switch m.Act["do"] {
			case "all":
				say(`{"id":%d,"ask":{"question":"q-7","name":"的确是它","detail":"全文"}}`, m.ID)
			case "close":
				say(`{"id":%d,"ask":{"question":"q-8","name":"会话","why":"working"}}`, m.ID)
			case "open":
				if m.Act["id"] == "gone" {
					say(`{"id":%d,"error":"moved","message":"/old"}`, m.ID)
				} else {
					say(`{"id":%d,"ok":{"app":"iTerm","tty":"ttys001"}}`, m.ID)
				}
			case "hold":
				say(`{"id":%d,"error":"%s","message":""}`, m.ID, m.Act["id"])
			case "off":
				os.Exit(1)
			default:
				say(`{"id":%d,"ok":{}}`, m.ID)
			}
		case "confirm":
			if m.Question == "q-7" {
				say(`{"id":%d,"ok":{}}`, m.ID)
			} else {
				say(`{"id":%d,"error":"expired","message":""}`, m.ID)
			}
		case "phones":
			say(`{"id":%d,"ok":{}}`, m.ID)
			if strings.Contains(in.Text(), `"error":"no network"`) {
				say(`{"event":"phone","answer":{"key":"k","yes":true}}`)
			}
		case "sessions":
			say(`{"event":"sessions"}`)
			say(`{"id":%d,"ok":{"hidden":3,"more":0,"reading":true,"items":[{"id":"s1","name":%q,"agent":"claude","dir":"/a","project":"a","state":"idle","app":"Rex","chat":"","last":"2026-01-02T03:04:05Z","pinned":true,"missing":false,"command":"cd /a"}]}}`, m.ID, m.Query)
		case "find":
			say(`{"id":%d,"ok":{"items":[{"id":"c9","name":"新群","app":"lark","scope":"group","state":"off"}]}}`, m.ID)
		}
	}
}

func start(t *testing.T, kind string) *Client {
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	c := New()
	c.Waits = []time.Duration{20 * time.Millisecond}
	file := filepath.Join(t.TempDir(), "new") // removed after Close, which ends whoever writes it
	c.Locate = func() (Command, error) {
		return Command{Args: []string{self}, Env: env("FAKE", kind, "FAKE_FILE", file)}, nil
	}
	c.Start()
	t.Cleanup(c.Close)
	return c
}

func within(t *testing.T) context.Context {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	t.Cleanup(cancel)
	return ctx
}

func TestState(t *testing.T) {
	c := start(t, "ok")
	s, err := c.Load(within(t))
	if err != nil {
		t.Fatal(err)
	}
	x := s.Chats[0]
	if s.ReadOnly || s.Version != "1.2.3" || s.Healthy != -1 || !s.WeChatAll || !s.Checked.IsZero() || s.Started.IsZero() || x.Name != "小林" || x.Reason != desk.ReasonLimit || x.State != desk.Stuck || !s.Trusts[0].Group {
		t.Fatalf("%+v", s)
	}
}

// Shikigami asks for a link, hears what came of it, and passes on the answer.
func TestPairing(t *testing.T) {
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	c, got := New(), make(chan string, 1)
	c.Locate = func() (Command, error) { return Command{Args: []string{self}, Env: env("FAKE", "phone")}, nil }
	c.Pairing = &Pairing{
		Now:    func() Pair { return Pair{Asking: &Asking{Key: "k"}} },
		Open:   func() error { return errors.New("no network") },
		Answer: func(key string, yes bool) { got <- fmt.Sprint(key, yes) },
	}
	c.Start()
	t.Cleanup(c.Close)
	select {
	case x := <-got:
		if x != "ktrue" {
			t.Error(x)
		}
	case <-within(t).Done():
		t.Fatal("no answer")
	}
}

// The service hears the app's language, also of one that starts later.
func TestLanguage(t *testing.T) {
	c := start(t, "language")
	said := func(lang string) {
		t.Helper()
		for end := time.Now().Add(10 * time.Second); time.Now().Before(end); time.Sleep(10 * time.Millisecond) {
			if s, err := c.Load(within(t)); err == nil && s.Version == lang {
				return
			}
		}
		t.Fatalf("never spoke %q", lang)
	}
	said("")
	c.Speak("ja")
	said("ja")
	c.mu.Lock()
	p := c.proc
	c.mu.Unlock()
	_ = p.in.Close()
	c.Speak("es")
	said("es")
}

func TestAskAndConfirm(t *testing.T) {
	c, ctx := start(t, "ok"), within(t)
	q, err := c.Do(ctx, desk.Action{Do: desk.CoverAll, Name: "看到的名字"})
	if err != nil || q == nil || q.ID != "q-7" || q.Action.Name != "的确是它" || q.Detail != "全文" {
		t.Fatalf("%+v %v", q, err)
	}
	if err := c.Confirm(ctx, q.ID); err != nil {
		t.Error(err)
	}
	if err := c.Confirm(ctx, "q-6"); !errors.Is(err, desk.ErrExpired) {
		t.Error(err)
	}
	if q, err := c.Do(ctx, desk.Action{Do: desk.Pause}); q != nil || err != nil {
		t.Error(q, err)
	}
	for code, want := range map[string]error{"expired": desk.ErrExpired, "gone": desk.ErrGone, "blocked": desk.ErrBlocked, "readonly": desk.ErrReadOnly, "unsure": desk.ErrUnsure} {
		if _, err := c.Do(ctx, desk.Action{Do: desk.Hold, ID: code}); !errors.Is(err, want) {
			t.Error(code, err)
		}
	}
}

func TestSessions(t *testing.T) {
	c, ctx := start(t, "ok"), within(t)
	told := make(chan bool, 64)
	c.Watch(func() { told <- true })
	h, err := c.Sessions(ctx, "登录", false)
	if err != nil || h.Hidden != 3 || !h.Reading || len(h.Items) != 1 {
		t.Fatalf("%+v %v", h, err)
	}
	if x := h.Items[0]; x.Name != "登录" || x.In != "Rex" || x.State != desk.Idle || !x.Pinned || x.Last.IsZero() || x.Command != "cd /a" {
		t.Errorf("%+v", x)
	}
	<-told
	var at *desk.Elsewhere
	if _, err := c.Do(ctx, desk.Action{Do: desk.Open, ID: "s1"}); !errors.As(err, &at) || at.App != "iTerm" || at.TTY != "ttys001" {
		t.Error(err)
	}
	var moved *desk.Moved
	if _, err := c.Do(ctx, desk.Action{Do: desk.Open, ID: "gone"}); !errors.As(err, &moved) || moved.Dir != "/old" {
		t.Error(err)
	}
	if q, err := c.Do(ctx, desk.Action{Do: desk.Close, ID: "s1"}); err != nil || q == nil || q.Why != "working" {
		t.Error(q, err)
	}
}

func TestReadOnly(t *testing.T) {
	if s, err := start(t, "readonly").Load(within(t)); err != nil || !s.ReadOnly {
		t.Fatal(s.ReadOnly, err)
	}
}

func TestNothingToShow(t *testing.T) {
	for kind, want := range map[string]desk.Fault{"newer": desk.AppOld, "setup": desk.NotSetUp, "broken": desk.Silent} {
		if _, err := start(t, kind).Load(within(t)); !errors.Is(err, want) {
			t.Errorf("%s: %v", kind, err)
		}
	}
	c := New()
	c.Locate = func() (Command, error) { return Command{}, errors.New("nowhere") }
	c.Start()
	defer c.Close()
	if _, err := c.Load(within(t)); !errors.Is(err, desk.Missing) {
		t.Error(err)
	}
}

// Without on-call set up the sessions can still be found.
func TestSessionsBeforeSetup(t *testing.T) {
	c, ctx := start(t, "setup"), within(t)
	if _, err := c.Load(ctx); !errors.Is(err, desk.NotSetUp) {
		t.Fatal(err)
	}
	if h, err := c.Sessions(ctx, "", false); err != nil || len(h.Items) != 1 {
		t.Error(h, err)
	}
}

// An old shikigami is brought up to date from the app.
func TestUpgrade(t *testing.T) {
	c, ctx := start(t, "old"), within(t)
	if _, err := c.Load(ctx); !errors.Is(err, desk.TooOld) {
		t.Fatal(err)
	}
	if _, err := c.Do(ctx, desk.Action{Do: desk.Retry}); err != nil {
		t.Fatal(err)
	}
	for {
		s, err := c.Load(ctx)
		if err == nil && s.Version == "1.2.3" {
			return
		}
		if ctx.Err() != nil {
			t.Fatal(err)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

// The child ends in the middle of something: that fails, the next one works,
// and the window keeps what it shows.
func TestRestart(t *testing.T) {
	c, ctx := start(t, "ok"), within(t)
	if _, err := c.Load(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Do(ctx, desk.Action{Do: desk.TurnOff}); err == nil {
		t.Fatal("no error")
	}
	if _, err := c.Load(ctx); err != nil {
		t.Error(err)
	}
	if _, err := c.Do(ctx, desk.Action{Do: desk.Pause}); err != nil {
		t.Error(err)
	}
}

// What is asked of a child that has just ended goes to the next one.
func TestUnsent(t *testing.T) {
	c, ctx := start(t, "ok"), within(t)
	var p *proc
	if err := c.until(ctx, func() bool { p = c.proc; return p != nil }, desk.NoFault); err != nil {
		t.Fatal(err)
	}
	_ = p.in.Close()
	if _, err := c.Do(ctx, desk.Action{Do: desk.Pause}); err != nil {
		t.Error(err)
	}
}

func TestFromItem(t *testing.T) {
	bin := filepath.Join(t.TempDir(), "shikigami")
	item := func(first string) []byte {
		return fmt.Appendf(nil, `{"ProgramArguments":[%q,"lark","oncall","tab"],"WorkingDirectory":"/","EnvironmentVariables":{"PATH":"/a:/b","SHIKIGAMI_HOME":"/h"},"KeepAlive":true}`, first)
	}
	if _, ok := fromItem(item(bin), "/z"); ok {
		t.Error("a program that is not there")
	}
	_ = os.WriteFile(bin, nil, 0o700)
	t.Setenv("SHIKIGAMI_HOME", "")
	how, ok := fromItem(item(bin), "/z")
	all := strings.Join(how.Env, "\n")
	if !ok || len(how.Args) != 1 || how.Dir != "/" || !strings.Contains(all, "PATH=/a:/b:/z") || !strings.HasSuffix(all, "SHIKIGAMI_HOME=/h") {
		t.Errorf("%+v", how)
	}
	t.Setenv("SHIKIGAMI_HOME", "/mine")
	if how, _ = fromItem(item(bin), "/z"); strings.Contains(strings.Join(how.Env, "\n"), "=/h") {
		t.Error("the home set by hand lost")
	}
}
