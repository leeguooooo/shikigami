package pair

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"os"
	"strings"
	"sync"
	"testing"
	"testing/synctest"
	"time"

	"github.com/tailscale/tailcat"
	"tailscale.com/tailcfg"
	"tailscale.com/types/key"
)

type memory struct {
	mu sync.Mutex
	b  []byte
}

func (m *memory) Load() ([]byte, error) { m.mu.Lock(); defer m.mu.Unlock(); return m.b, nil }
func (m *memory) Save(b []byte) error   { m.mu.Lock(); defer m.mu.Unlock(); m.b = b; return nil }

// wires stands in for tailcat: the key it vouches for is that of the caller.
type wires struct {
	h       *Host
	address string
	closed  bool
	dropped []string
}

func (w *wires) Address() string { return w.address }
func (w *wires) Drop(k string)   { w.dropped = append(w.dropped, k) }
func (w *wires) Close() error    { w.closed = true; return nil }

func (w *wires) dial(_ context.Context, _, node string) (net.Conn, error) {
	var k key.NodePrivate
	if err := k.UnmarshalText([]byte(node)); err != nil {
		return nil, err
	}
	if w.closed || !w.h.allow(k.Public().String()) {
		return nil, errors.New("no answer")
	}
	here, there := net.Pipe()
	go w.h.serve(there, k.Public().String())
	return here, nil
}

// echo is a service that says back what it is asked.
func echo() (io.ReadWriteCloser, error) {
	here, there := net.Pipe()
	go func() {
		for in := bufio.NewScanner(there); in.Scan(); {
			if _, err := there.Write(append(in.Bytes(), '\n')); err != nil {
				return
			}
		}
	}()
	return here, nil
}

func setup(t *testing.T) (*Host, *wires) {
	t.Helper()
	ci := tailcat.ConnInfo{ServerPublic: tailcat.NodePublic{NodePublic: key.NewNode().Public()}, RegionID: tailcfg.DERPRegionID(1)}
	h := NewHost("Studio", &memory{}, echo)
	w := &wires{h: h, address: string(ci.Addr())}
	h.listen = func(context.Context, *Host, *kept) (tunnel, error) { w.closed = false; return w, nil }
	if err := h.Start(t.Context()); err != nil {
		t.Fatal(err)
	}
	return h, w
}

func phone(w *wires) *Mac { m := NewMac(&memory{}); m.dial = w.dial; return m }

// join pairs a phone, the user answering yes or no.
func join(t *testing.T, h *Host, m *Mac, yes bool) error {
	t.Helper()
	return m.Pair(t.Context(), h.Status().Link, "Phone\n of mine", func(code string) {
		synctest.Wait()
		a := h.Status().Asking
		if a == nil || a.Code != code || len(code) != 6 || a.Name != "Phone of mine" {
			t.Errorf("asks as %+v, the phone shows %q", a, code)
			return
		}
		if err := h.Answer(a.Key, yes); err != nil {
			t.Error(err)
		}
	})
}

func open(t *testing.T, h *Host) {
	t.Helper()
	if err := h.OpenLink(t.Context()); err != nil {
		t.Fatal(err)
	}
}

func talk(t *testing.T, c io.ReadWriter, line string) string {
	t.Helper()
	if _, err := io.WriteString(c, line+"\n"); err != nil {
		t.Fatal(err)
	}
	b := make([]byte, 4096)
	n, err := c.Read(b)
	if err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(string(b[:n]))
}

func TestPairAndTalk(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		h, w := setup(t)
		if h.tunnel != nil {
			t.Fatal("listens with nobody to listen for")
		}
		open(t, h)
		m := phone(w)
		if err := join(t, h, m, true); err != nil {
			t.Fatal(err)
		}
		if name, ok := m.Name(); !ok || name != "Studio" {
			t.Errorf("paired with %q, %v", name, ok)
		}
		s := h.Status()
		if s.Link != "" || s.Asking != nil || len(s.Phones) != 1 {
			t.Errorf("after pairing: %+v", s)
		}
		c, err := m.Dial(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		if got := talk(t, c, `{"id":1,"do":"act","act":{"do":"pause"}}`); !strings.Contains(got, `"do":"pause"`) {
			t.Errorf("the service got %s", got)
		}
		if got := talk(t, c, `{"id":2,"do":"act","act":{"do":"trustall"}}`); got != `{"error":"readonly","id":2}` {
			t.Errorf("trusting everybody: %s", got)
		}
		// Quiet for long, but there.
		read := make(chan error, 1)
		go func() {
			for in := bufio.NewScanner(c); ; {
				if !in.Scan() {
					read <- in.Err()
					return
				}
			}
		}()
		time.Sleep(10 * time.Minute)
		synctest.Wait()
		if s := h.Status(); !s.Online[s.Phones[0].Key] {
			t.Error("a quiet phone was dropped")
		}
		// Removed, it is out at once and stays out.
		if err := h.Remove(s.Phones[0].Key); err != nil {
			t.Fatal(err)
		}
		<-read
		synctest.Wait()
		if len(w.dropped) != 1 || !w.closed || len(h.Status().Online) != 0 {
			t.Errorf("after removing: dropped %v, closed %v", w.dropped, w.closed)
		}
		if _, err := m.Dial(t.Context()); err == nil {
			t.Error("a removed phone came back")
		}
		h.Close()
	})
}

func TestRemovedWhileALinkIsOpen(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		h, w := setup(t)
		open(t, h)
		m := phone(w)
		if err := join(t, h, m, true); err != nil {
			t.Fatal(err)
		}
		_ = h.Remove(h.Status().Phones[0].Key)
		synctest.Wait()
		open(t, h)
		// It gets through, and is asked about like any new one.
		if _, err := m.Dial(t.Context()); !errors.Is(err, ErrUnpaired) {
			t.Errorf("a removed phone: %v", err)
		}
		h.Close()
		synctest.Wait()
	})
}

func TestNobodyWithoutTheUser(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		h, w := setup(t)
		open(t, h)
		link := h.Status().Link
		if err := join(t, h, phone(w), false); !errors.Is(err, ErrRefused) {
			t.Errorf("turned away: %v", err)
		}
		// The second to ask is turned away while the first one waits.
		first := make(chan error, 1)
		waits := make(chan struct{})
		go func() { first <- phone(w).Pair(t.Context(), link, "one", func(string) { close(waits) }) }()
		<-waits
		if err := phone(w).Pair(t.Context(), link, "two", func(string) { t.Error("got a code") }); !errors.Is(err, ErrRefused) {
			t.Errorf("the second one: %v", err)
		}
		if a := h.Status().Asking; a == nil || a.Name != "one" {
			t.Errorf("asks: %+v", a)
		}
		// Unanswered, it ends with the link.
		time.Sleep(openFor + time.Second)
		if err := <-first; !errors.Is(err, ErrRefused) {
			t.Errorf("unanswered: %v", err)
		}
		synctest.Wait()
		if s := h.Status(); s.Link != "" || s.Asking != nil || len(s.Phones) != 0 || !w.closed {
			t.Errorf("after the time: %+v, closed %v", s, w.closed)
		}
		if err := phone(w).Pair(t.Context(), link, "late", func(string) {}); err == nil {
			t.Error("an old link still works")
		}
		if err := h.Answer("nodekey:other", true); err == nil {
			t.Error("agreed to nobody")
		}
	})
}

// To agree in Lark, the user may leave the app on the phone that asks.
func TestAnsweredWhileThePhoneIsAway(t *testing.T) {
	for _, yes := range []bool{true, false} {
		synctest.Test(t, func(t *testing.T) {
			h, w := setup(t)
			open(t, h)
			link := h.Status().Link
			m := phone(w)
			ctx, cancel := context.WithCancel(t.Context())
			if err := m.Pair(ctx, link, "one", func(string) { cancel() }); err == nil {
				t.Error("paired")
			}
			synctest.Wait()
			a := h.Status().Asking
			if a == nil {
				t.Fatal("the question went with the phone")
			}
			if err := h.Answer(a.Key, yes); err != nil {
				t.Fatal(err)
			}
			// It is another run of the app that comes back.
			back := NewMac(m.Store)
			back.dial = w.dial
			err := back.Pair(t.Context(), link, "one", func(string) { t.Error("asked again") })
			if yes && err != nil || !yes && !errors.Is(err, ErrRefused) {
				t.Errorf("agreed %v: %v", yes, err)
			}
			if _, ok := back.Name(); ok != yes {
				t.Errorf("agreed %v, paired %v", yes, ok)
			}
			h.Close()
			synctest.Wait()
		})
	}
}

// Woken, the phone shows the same code and gets its answer.
func TestWaitsThroughALostConnection(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		h, w := setup(t)
		open(t, h)
		m, shown, done := phone(w), []string{}, make(chan error, 1)
		go func() {
			done <- m.Pair(t.Context(), h.Status().Link, "one", func(c string) { shown = append(shown, c) })
		}()
		time.Sleep(10 * time.Minute)
		synctest.Wait()
		a := h.Status().Asking
		m.Wake()
		time.Sleep(5 * time.Second)
		synctest.Wait()
		if b := h.Status().Asking; a == nil || b == nil || *a != *b || len(shown) != 1 || shown[0] != a.Code {
			t.Errorf("asked %+v, then %+v, shown %v", a, b, shown)
		}
		if err := h.Answer(a.Key, true); err != nil {
			t.Error(err)
		}
		if err := <-done; err != nil {
			t.Error(err)
		}
		h.Close()
		synctest.Wait()
	})
}

// One that gave up does not keep another out.
func TestAnotherTakesThePlace(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		h, w := setup(t)
		open(t, h)
		ctx, cancel := context.WithCancel(t.Context())
		_ = phone(w).Pair(ctx, h.Status().Link, "one", func(string) { cancel() })
		synctest.Wait()
		old := h.Status().Asking
		if err := join(t, h, phone(w), true); err != nil {
			t.Fatal(err)
		}
		if err := h.Answer(old.Key, true); err == nil {
			t.Error("agreed to the one that is gone")
		}
		if s := h.Status(); len(s.Phones) != 1 || s.Phones[0].Key == old.Key {
			t.Errorf("paired: %+v", s.Phones)
		}
		h.Close()
		synctest.Wait()
	})
}

func TestKept(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		h, w := setup(t)
		open(t, h)
		m := phone(w)
		if err := join(t, h, m, true); err != nil {
			t.Fatal(err)
		}
		h.Close()
		again := NewHost("Studio", h.Store, echo)
		again.listen = func(context.Context, *Host, *kept) (tunnel, error) { w.closed = false; return w, nil }
		w.h = again
		if err := again.Start(t.Context()); err != nil {
			t.Fatal(err)
		}
		c, err := m.Dial(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		_ = c.Close()
		again.Close()
		synctest.Wait()
		broken := NewHost("Studio", &memory{b: []byte("{")}, echo)
		if err := broken.Start(t.Context()); err == nil {
			t.Error("started over with a list that it could not read")
		}
	})
}

func TestSift(t *testing.T) {
	for line, want := range map[string]string{
		`{"id":1,"do":"hello","protocol":1,"locale":"ja"}`:              "on",
		`{"id":1,"do":"find","app":"lark","scope":"group","query":"a"}`: "on",
		`{"id":1,"do":"confirm","question":"q"}`:                        "on",
		`{"id":1,"do":"act","act":{"do":"cover","id":"c"}}`:             "on",
		`{"id":1,"do":"daily","day":"2026-12-28","rule":"x"}`:           "on",
		`{"id":1,"do":"daily","kind":"person","key":"k","by":"group"}`:  "on",
		`{"id":1,"do":"daily","day":"2026-12-28","span":"week"}`:        "on",
		`{"id":1,"do":"year","year":2026,"rule":"x"}`:                   "on",
		`{"id":1,"do":"act","act":{"do":"dd-done","id":"b:0a1b"}}`:      "on",
		`{"id":1,"do":"act","act":{"do":"leave-end"}}`:                  "on",
		`{"id":1,"do":"act","act":{"do":"wt-drop","id":"c"}}`:           "on",
		`{"id":1,"do":"act","act":{"do":"de-pick","id":"q"}}`:           "on",
		`{"id":1,"do":"act","act":{"do":"limit","id":"c"}}`:             "on",
		`{"id":1,"do":"act","act":{"do":"level","id":"c"}}`:             "on",
		`{"id":1,"do":"act","act":{"do":"pp-mark","tag":"chats"}}`:      "on",
		`{"id":1,"do":"act","act":{"do":"pp-mark","tag":"all"}}`:        "readonly",
		`{"id":1,"do":"act","act":{"do":"pp-mark","tag":"people"}}`:     "readonly",
		`{"id":1,"do":"act","act":{"do":"leave-set"}}`:                  "readonly",
		`{"id":1,"do":"act","act":{"do":"bd-done","id":"0a1b"}}`:        "readonly",
		`{"do":"ping"}`:            "pong",
		`{"id":1,"do":"sessions"}`: "unknown",
		`{"id":1,"do":"act","act":{"do":"open","id":"s"}}`:         "readonly",
		`{"id":1,"do":"act","act":{"do":"trust","id":"c"}}`:        "readonly",
		`{"id":1,"do":"act","act":{"do":"retry","rule":"all"}}`:    "on",
		`{"id":1,"do":"act","act":{"do":"pause","do":"trustall"}}`: "readonly",
		`nonsense`: "unknown",
		`{"id":1,"do":"act","act":{"do":"cover","id":"c","tag":"x","rule":"off"},"x":1}`: "on",
	} {
		on, answer := sift([]byte(line))
		switch want {
		case "on":
			if on == nil || strings.Contains(string(on), "rule") || !json.Valid(on) {
				t.Errorf("%s: %s, %s", line, on, answer)
			}
		default:
			if on != nil || !strings.Contains(string(answer), want) {
				t.Errorf("%s: %s, %s", line, on, answer)
			}
		}
	}
}

// Moving on-call is for Macs: from a phone the line is refused.
func TestShiftLine(t *testing.T) {
	line := []byte(`{"id":1,"do":"shift","app":"lark","who":"w","step":"take","shift":"s","cover":{"all":true},"x":1}`)
	if on := shift(line); !strings.Contains(string(on), `"cover":{"all":true}`) || strings.Contains(string(on), `"x"`) {
		t.Errorf("%s", on)
	}
	if on, answer := sift(line); on != nil || !strings.Contains(string(answer), "unknown") {
		t.Errorf("%s, %s", on, answer)
	}
	for _, other := range []string{`{"id":1,"do":"act","act":{"do":"trustall"}}`, `{"do":"shift"}`, "nonsense"} {
		if on := shift([]byte(other)); on != nil {
			t.Errorf("%s: %s", other, on)
		}
	}
}

// The words of an answer go along, and with nothing else.
func TestSiftReply(t *testing.T) {
	for _, do := range []string{"level", "reply", "de-pick", "de-say", "wt-send", "tk-say", "tk-pick"} {
		on, _ := sift([]byte(`{"id":1,"do":"act","act":{"do":"` + do + `","id":"a4","text":"the blue one"}}`))
		if !strings.Contains(string(on), "the blue one") {
			t.Errorf("%s: %s", do, on)
		}
	}
	if on, _ := sift([]byte(`{"id":1,"do":"act","act":{"do":"limit","id":"c","app":"wechat","text":"20"}}`)); !strings.Contains(string(on), `"text":"20"`) {
		t.Errorf("%s", on)
	}
	if on, _ := sift([]byte(`{"id":1,"do":"act","act":{"do":"pp-mark","id":"c","tag":"chats","text":"off"}}`)); !strings.Contains(string(on), `"tag":"chats","text":"off"`) {
		t.Errorf("%s", on)
	}
	on, _ := sift([]byte(`{"id":1,"do":"act","act":{"do":"agree","id":"a1","text":"x"}}`))
	if strings.Contains(string(on), "text") {
		t.Errorf("%s", on)
	}
}

func TestLinks(t *testing.T) {
	_, w := setup(t)
	for _, good := range []string{scheme + w.address, page + w.address, " " + page + w.address + "\n"} {
		if a, ok := addressIn(good); !ok || a != w.address {
			t.Errorf("%q: %q, %v", good, a, ok)
		}
	}
	for _, bad := range []string{"", "https://example.com", scheme, scheme + "tcnonsense", "tc123", "https://example.com/#" + w.address} {
		if IsLink(bad) {
			t.Errorf("%q is no link", bad)
		}
	}
}

// TestTailcat goes through the real relays, so only when asked to.
func TestTailcat(t *testing.T) {
	if os.Getenv("PAIR_REAL") == "" {
		t.Skip("PAIR_REAL is not set")
	}
	h := NewHost("Studio", &memory{}, echo)
	defer h.Close()
	open(t, h)
	m := NewMac(&memory{})
	err := m.Pair(t.Context(), h.Status().Link, "Phone", func(code string) {
		if err := h.Answer(h.Status().Asking.Key, true); err != nil {
			t.Error(err)
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	for range 2 { // the second time with a Mac that started again
		began := time.Now()
		c, err := m.Dial(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		if got := talk(t, c, `{"id":1,"do":"act","act":{"do":"pause"}}`); !strings.Contains(got, "pause") {
			t.Error(got)
		}
		t.Log("connected and answered in", time.Since(began))
		_ = c.Close()
		h.Close()
		if err := h.Start(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	if err := h.Remove(h.Status().Phones[0].Key); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	if _, err := m.Dial(ctx); err == nil {
		t.Error("a removed phone came back")
	}
}

// The people the user knows stay on the Mac.
func TestNoPeople(t *testing.T) {
	on, answer := sift([]byte(`{"id":1,"do":"hello","protocol":1,"people":true}`))
	if answer != nil || strings.Contains(string(on), "people") {
		t.Errorf("%s %s", on, answer)
	}
	if on, _ := sift([]byte(`{"id":1,"do":"join","app":"slack","step":"connect","key":"k"}`)); on != nil {
		t.Error("a phone may connect an app")
	}
	if on, _ := sift([]byte(`{"id":1,"do":"hello","protocol":1,"apps":["lark","slack"]}`)); !strings.Contains(string(on), `"apps":["lark","slack"]`) {
		t.Errorf("which apps the phone knows is lost: %s", on)
	}
	if on, _ := sift([]byte(`{"id":1,"do":"hello","protocol":1,"cards":["did"]}`)); !strings.Contains(string(on), `"cards":["did"]`) {
		t.Errorf("which cards the phone knows is lost: %s", on)
	}
	for _, v := range []string{"pp-set", "pp-say", "pp-link", "pp-undo", "pp-mark"} {
		if on, _ := sift([]byte(`{"id":1,"do":"act","act":{"do":"` + v + `"}}`)); on != nil {
			t.Errorf("a phone may %s", v)
		}
	}
}
