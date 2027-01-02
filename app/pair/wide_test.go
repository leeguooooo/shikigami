package pair

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math/rand/v2"
	"net"
	"os"
	"slices"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

// What a phone may ask for, item by item. Nothing is added here for the sake of
// another Mac: that one has lists of its own.
func TestPhoneList(t *testing.T) {
	const want = "admit agree all aw-say aw-seen ch-learn ch-voice ch-wish cover dd-done dd-open de-drop de-pick de-say direct gr-send gr-stop gr-write hold later leave leave-end level limit live mv-host mv-no mv-now mv-thing off pause refuse reopen reply resume retry review tk-again tk-hear tk-no tk-pick tk-say tk-undo tk-work tk-yes trial unall wt-drop wt-send wt-undo wt-write"
	got := []string{}
	for v := range verbs {
		got = append(got, v)
	}
	slices.Sort(got)
	if strings.Join(got, " ") != want {
		t.Errorf("a phone may %s", strings.Join(got, " "))
	}
	for do := range reads {
		on, _ := sift([]byte(`{"id":1,"do":"` + do + `"}`))
		if may := slices.Contains([]string{"find", "daily", "year", "confirm"}, do); (on != nil) != may {
			t.Errorf("a phone asks for %s: %s", do, on)
		}
	}
	on, _ := sift([]byte(`{"id":1,"do":"hello","protocol":1,"people":true,"far":true,"phones":true,"notifies":true}`))
	var m map[string]any
	if _ = json.Unmarshal(on, &m); len(m) != 5 || m["folks"] != true { // with id, do, protocol and locale
		t.Errorf("a phone says hello with %s", on)
	}
}

func TestWide(t *testing.T) {
	on := string(wide([]byte(`{"id":1,"do":"hello","protocol":1,"phones":true,"notifies":true,"shares":true,"sites":true,"far":false}`)))
	if !strings.Contains(on, `"far":true`) || !strings.Contains(on, `"people":true`) || strings.Contains(on, "phones") || strings.Contains(on, "notifies") || strings.Contains(on, "shares") || strings.Contains(on, "sites") {
		t.Errorf("%s", on)
	}
	for _, no := range []string{`{"do":"find"}`, `{"id":1,"do":"act","act":{"do":"connect","app":"slack"}}`, `{"id":1,"do":"act","act":{"do":"sm-give","id":"a","text":"x"}}`, `{"id":1,"do":"act","act":{"do":"trust","id":["x"]}}`, `{"id":1,"do":"join"}`, `{"id":1,"do":"phones"}`, `{"id":1,"do":"same","list":[]}`, `{"id":1,"do":"notified"}`, `{"id":1,"do":"shift"}`, `{"id":1,"do":"folks"}`, `{"id":1,"do":"person","key":"k"}`, `{"id":1,"do":"what"}`, "nonsense"} {
		if on := wide([]byte(no)); on != nil {
			t.Errorf("%s: %s", no, on)
		}
	}
	if on := string(wide([]byte(`{"id":1,"do":"act","act":{"do":"trust","id":"x","app":"slack","tag":"a","rule":"b","person":"c","text":"d","more":"e"},"more":"f"}`))); on != `{"act":{"do":"trust","id":"x","app":"slack","tag":"a","rule":"b","person":"c","text":"d"},"do":"act","id":1}` {
		t.Errorf("%s", on)
	}
	// The map of the memory is the same there, and a phone gets none of it.
	around := []byte(`{"around":{"kind":"word","ref":"work:x"},"do":"memory","id":1}`)
	if on := string(wide(around)); on != string(around) {
		t.Errorf("%s", on)
	}
	if on, _ := sift(around); on != nil {
		t.Errorf("a phone gets %s", on)
	}
	// Said twice, both sides read the same.
	if on := wide([]byte(`{"id":1,"do":"find","do":"join"}`)); on != nil {
		t.Errorf("%s", on)
	}
}

// atHome is what only the Mac itself does, and why. A new action either stands in
// acts or gets a line here.
var atHome = map[string]string{
	"moment-on": "Only this Mac can enable replies on the user’s posts", "moment-off": "The switch belongs to this Mac",
	"connect": "signs in", "begin": "signs in", "first": "signs in", "ai-login": "signs in",
	"dy-install": "signs in", "dy-list": "signs in", "dy-connect": "signs in", "dy-signin": "signs in", "dy-check": "signs in", "dy-cancel": "signs in",
	"me-start": "signs in to GitHub", "me-hub": "signs in to GitHub", "me-new": "signs in to GitHub", "me-connect": "signs in to GitHub",
	"rx-show": "opens a window there", "ch-usual": "opens a window there", "tr-open": "opens a window there", "bg-show": "opens a window there",
	"rc-open": "opens a window there", "dy-open": "opens a window there", "dy-visit": "opens a window there", "me-open": "opens a window there", "ml-gmail": "opens a window there",
	"sm-give": "takes the proof of the user in the window there", "st-give": "takes the proof of the user in the window there", "sealed": "comes from the app there, which checked a phone's signature",
	"wc-take": "takes the clipboard there",
	"bk-save": "takes a file there", "bk-open": "takes a file there", "fd-file": "takes a file there", "me-in-folder": "takes a file there", "me-in-web": "takes a file there",
	"nt-open": "is for a notification there", "nt-yes": "is for a notification there", "nt-no": "is for a notification there", "nt-test": "is for a notification there",
}

func TestEveryAction(t *testing.T) {
	b, err := os.ReadFile("../../src/platforms/lark/oncall-app.ts")
	if err != nil {
		t.Skip(err)
	}
	h, _ := setup(t)
	h.kept.Phones = []Phone{{Key: "mac", Name: "Studio", Mac: true}}
	noted := ""
	h.Did = func(_ Phone, what string) { noted = what }
	known := map[string]bool{}
	for _, list := range []string{"const LOOKING = [", "const ACTING = ["} {
		_, part, ok := strings.Cut(string(b), list)
		part, _, end := strings.Cut(part, "]")
		if !ok || !end {
			t.Fatal("where are they?")
		}
		for i, do := range strings.Split(part, "\"") {
			if i%2 == 0 {
				continue
			}
			known[do] = true
			if MayDo(do) == (atHome[do] != "") {
				t.Errorf("%s: may another Mac do it?", do)
			}
			noted = ""
			if on := wide([]byte(`{"id":1,"do":"act","act":{"do":"` + do + `"}}`)); on != nil {
				h.note("mac", on)
			}
			if want := MayDo(do) && !looks[do]; (noted == do) != want {
				t.Errorf("%s is written down: %q", do, noted)
			}
		}
	}
	if len(known) < 250 {
		t.Errorf("only %d", len(known))
	}
	for do := range acts {
		if !known[do] {
			t.Errorf("%s is none", do)
		}
	}
	for do := range atHome {
		if !known[do] {
			t.Errorf("%s is none", do)
		}
	}
}

// everyRequest is what the service can be asked, from oncall-app.ts. What a Mac
// that may do everything does not get says why.
func TestEveryRequest(t *testing.T) {
	b, err := os.ReadFile("../../src/platforms/lark/oncall-app.ts")
	if err != nil {
		t.Skip(err)
	}
	_, part, ok := strings.Cut(string(b), "switch (m.do) {")
	part, _, _ = strings.Cut(part, "default: throw")
	if !ok {
		t.Fatal("where are they?")
	}
	other := map[string]string{
		"hello": "written anew", "act": "goes by the verb", "shift": "has a line of its own",
		"phone-memory":  "only a phone asks for summaries",
		"phone-edit":    "edits from paired phones only",
		"phone-library": "only a phone asks for these projections",
		"folks":         "for a phone, this one has the whole page", "person": "for a phone too",
		"same":  "a yes to a kind of work is given and kept on the Mac itself",
		"sites": "a yes to signing in is given and kept on the Mac itself",
		"join":  "signs in to an app", "phones": "the pairing is that of the Mac itself", "notified": "notifications show on the Mac itself",
	}
	n := 0
	for _, x := range strings.Split(part, "case \"")[1:] {
		do, _, _ := strings.Cut(x, "\"")
		if n++; reads[do] == (other[do] != "") {
			t.Errorf("%s: may another Mac ask for it?", do)
		}
	}
	if n < 15 {
		t.Errorf("only %d", n)
	}
}

// counted tells how much came over a connection.
type counted struct {
	net.Conn
	n *int
}

func (c counted) Read(p []byte) (int, error) { n, err := c.Conn.Read(p); *c.n += n; return n, err }

// crowd is a state with many people, made up, with one thing in it that changes.
func crowd(people, turn int) []byte {
	r := rand.New(rand.NewPCG(1, 2))
	word := func(n int) string {
		b := make([]rune, n)
		for i := range b {
			b[i] = rune(0x4e00 + r.IntN(3000))
		}
		return string(b)
	}
	list := []any{}
	faces := map[string]string{}
	for i := range people {
		id := fmt.Sprintf("ou_%032x", r.Uint64())
		faces[id] = fmt.Sprintf("%016x%016x.png", r.Uint64(), r.Uint64())
		facts := []any{}
		for range 6 {
			facts = append(facts, map[string]any{"text": word(24), "at": time.Unix(1.7e9+int64(r.IntN(3e7)), 0), "from": "lark"})
		}
		list = append(list, map[string]any{"id": id, "name": word(3), "team": word(6), "title": word(5), "days": r.IntN(30), "facts": facts, "accounts": []any{map[string]any{"key": id, "name": word(3), "app": "lark"}}, "n": i})
	}
	b, _ := json.Marshal(map[string]any{"event": "state", "state": map[string]any{"turn": turn, "people": map[string]any{"people": list, "faces": faces}}})
	return b
}

// A Mac that may do everything gets the pictures and all it asks for, and the
// state again and again for next to nothing.
func TestWholeOverTheWire(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		n := net2{}
		laptop, studio := n.mac(t, "Laptop", false), n.mac(t, "Studio", false)
		defer laptop.Host.Close()
		defer studio.Host.Close()
		meet(t, laptop, studio)
		id, got := laptop.all(t)[0].ID, 0
		dial := laptop.dial
		laptop.dial = func(ctx context.Context, a, k string) (net.Conn, error) {
			c, err := dial(ctx, a, k)
			if err != nil {
				return nil, err
			}
			return counted{c, &got}, nil
		}
		studio.Host.Picture = func(file string) []byte { return []byte("face " + file) }
		// Before the yes there are no pictures and no sessions.
		c := reaches(t, laptop, id)
		if got := talk(t, c, `{"id":3,"do":"picture","file":"x"}`); !strings.Contains(got, "unknown") {
			t.Errorf("a picture without a yes: %s", got)
		}
		if got := talk(t, c, `{"id":4,"do":"sessions"}`); !strings.Contains(got, "unknown") {
			t.Errorf("sessions without a yes: %s", got)
		}
		_ = c.Close()
		if err := studio.Host.Let(studio.only(t).Key, true); err != nil {
			t.Fatal(err)
		}
		c = reaches(t, laptop, id)
		if got := talk(t, c, `{"id":3,"do":"picture","file":"x"}`); got != `{"id":3,"ok":{"picture":"ZmFjZSB4"}}` {
			t.Errorf("%s", got)
		}
		if got := talk(t, c, `{"id":4,"do":"sessions","all":true}`); !strings.Contains(got, `"all":true`) {
			t.Errorf("%s", got)
		}
		_ = c.Close()
		studio.Host.Service = func() (io.ReadWriteCloser, error) {
			here, there := net.Pipe()
			go func() {
				in := bufio.NewScanner(there)
				for turn := 0; in.Scan(); turn++ {
					_, _ = there.Write(append(crowd(300, turn), '\n'))
				}
			}()
			return here, nil
		}
		w, err := laptop.Dial(t.Context(), id)
		if err != nil {
			t.Fatal(err)
		}
		in := bufio.NewScanner(w)
		in.Buffer(nil, 16<<20)
		for turn := range 3 {
			got = 0
			_, _ = io.WriteString(w, `{"id":1,"do":"front"}`+"\n")
			if !in.Scan() || !bytes.Equal(in.Bytes(), crowd(300, turn)) {
				t.Fatal("the state changed on the way", in.Err())
			}
			t.Logf("state %d: %d KB, over the wire %.1f KB", turn, len(in.Bytes())>>10, float64(got)/1024)
			if turn > 0 && got > len(in.Bytes())/50 {
				t.Errorf("%d bytes for one change", got)
			}
		}
		_ = w.Close()
		synctest.Wait()
	})
}

// TestWholeForReal measures through a real tunnel, so only when asked to. With
// TS_DEBUG_ALWAYS_USE_DERP=1 it goes through the relays.
func TestWholeForReal(t *testing.T) {
	if os.Getenv("PAIR_REAL") == "" {
		t.Skip("PAIR_REAL is not set")
	}
	service := func() (io.ReadWriteCloser, error) {
		here, there := net.Pipe()
		go func() {
			in := bufio.NewScanner(there)
			for turn := 0; in.Scan(); turn++ {
				_, _ = there.Write(append(crowd(300, turn), '\n'))
			}
		}()
		return here, nil
	}
	studio := NewHost("Studio", &memory{}, service)
	studio.Prove = func(string) error { return nil }
	studio.Picture = func(string) []byte { // each one another
		face := make([]byte, 30<<10)
		for i := range face {
			face[i] = byte(rand.IntN(256))
		}
		return face
	}
	NewMacs(&memory{}, studio)
	defer studio.Close()
	host := NewHost("Laptop", &memory{}, echo)
	defer host.Close()
	laptop := NewMacs(&memory{}, host)
	open(t, studio)
	sure := make(chan struct{})
	close(sure)
	if err := laptop.Pair(t.Context(), studio.Status().Link, func(string) {
		if err := studio.Admit(studio.Status().Asking.Key); err != nil {
			t.Error(err)
		}
	}, sure); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		began := time.Now()
		w, err := laptop.Dial(t.Context(), laptop.all(t)[0].ID)
		if err != nil {
			t.Fatal(err)
		}
		up := time.Since(began)
		in := bufio.NewScanner(w)
		in.Buffer(nil, 16<<20)
		ask := func(line string) time.Duration {
			at := time.Now()
			_, _ = io.WriteString(w, line+"\n")
			for in.Scan() {
				if !strings.Contains(in.Text()[:min(40, len(in.Text()))], "pong") {
					return time.Since(at)
				}
			}
			t.Fatal(in.Err())
			return 0
		}
		first, again := ask(`{"id":1,"do":"front"}`), ask(`{"id":1,"do":"front"}`)
		at := time.Now()
		for i := range 50 {
			_, _ = fmt.Fprintf(w, "{\"id\":%d,\"do\":\"picture\",\"file\":\"x\"}\n", i)
		}
		for n := 0; n < 50 && in.Scan(); {
			if strings.Contains(in.Text(), "picture") {
				n++
			}
		}
		t.Logf("connected %v, first state %v, the next %v, 50 pictures of 30 KB %v", up.Round(time.Millisecond), first.Round(time.Millisecond), again.Round(time.Millisecond), time.Since(at).Round(time.Millisecond))
		_ = w.Close()
	}
}

func TestPhoneMemory(t *testing.T) {
	on, answer := sift([]byte(`{"id":2,"do":"phone-memory","key":"example","query":"budget","from":30,"answer":true,"map":true,"matter":"private","around":{},"people":true}`))
	var got map[string]any
	if answer != nil || json.Unmarshal(on, &got) != nil || len(got) != 5 || got["key"] != "example" || got["from"] != float64(30) || got["query"] != "budget" {
		t.Fatalf("unexpected forwarded request: %s", on)
	}
	if on, _ := sift([]byte(`{"id":3,"do":"memory","answer":true}`)); on != nil {
		t.Fatal("full memory request reached Mac")
	}
}

func TestPhoneDetailFields(t *testing.T) {
	for _, raw := range []string{`{"id":1,"do":"person","key":"abc","details":true,"quote":true,"recordings":true}`, `{"id":1,"do":"person","key":"abc"}`} {
		out, _ := sift([]byte(raw))
		if strings.Contains(string(out), "details") != strings.Contains(raw, "details") || strings.Contains(string(out), "quote") || strings.Contains(string(out), "recordings") {
			t.Fatal(string(out))
		}
	}
}

func TestPhoneLibrary(t *testing.T) {
	for _, tt := range []struct {
		by, params string
		fields     int
	}{
		{"list", `"key":"p","query":"x","from":30`, 6},
		{"detail", `"key":"m"`, 4},
		{"map", `"key":"m","kind":"matter"`, 5},
		{"map", `"key":"","kind":""`, 5},
		{"look", `"query":"x"`, 4},
		{"answer", `"query":"x"`, 4},
	} {
		in := []byte(`{"id":1,"do":"phone-library","by":"` + tt.by + `",` + tt.params + `,"people":true,"act":{"do":"mm-forget"},"raw":true,"around":{}}`)
		on, answer := sift(in)
		var m map[string]any
		if answer != nil || json.Unmarshal(on, &m) != nil || len(m) != tt.fields || m["by"] != tt.by || m["act"] != nil || m["people"] != nil || m["raw"] != nil || m["around"] != nil {
			t.Fatalf("unexpected projection %s", on)
		}
		if wide(in) != nil {
			t.Fatal("phone request reached remote desktop interface")
		}
	}
	for _, bad := range []string{`"by":"edit"`, `"by":"list","from":-1`, `"by":"map","kind":"matter"`, `"by":"detail"`, `"by":"answer"`} {
		if on, _ := sift([]byte(`{"id":1,"do":"phone-library",` + bad + `}`)); on != nil {
			t.Fatal(string(on))
		}
	}
}

func TestPhoneEditIsSeparate(t *testing.T) {
	for _, verb := range []string{"pp-set", "pp-link", "pp-part", "mm-name", "mm-same", "mm-two", "mm-split", "mm-forget"} {
		in := []byte(`{"id":5,"do":"phone-edit","act":{"do":"` + verb + `","id":"a","person":"b","tag":"call","text":"test","app":"lark","extra":true},"people":true}`)
		out, _ := sift(in)
		if out == nil || wide(in) != nil || strings.Contains(string(out), "extra") || strings.Contains(string(out), "lark") || strings.Contains(string(out), "people") {
			t.Fatal(verb, string(out))
		}
		if any, _ := sift([]byte(strings.Replace(string(in), "phone-edit", "act", 1))); any != nil {
			t.Fatal("normal action let through", verb)
		}
	}
	for _, verb := range []string{"pp-mark", "pp-learn", "pp-hand", "mm-cut", "reply", "send", "close"} {
		if out, _ := sift([]byte(`{"id":2,"do":"phone-edit","act":{"do":"` + verb + `","id":"x"}}`)); out != nil {
			t.Fatal(verb)
		}
	}
}

func TestPhoneThumbnail(t *testing.T) {
	h := &Host{kept: &kept{Phones: []Phone{{Key: "paired"}, {Key: "desktop", Mac: true}}}}
	calls := 0
	h.Thumbnail = func(id string) []byte {
		calls++
		if id != "person" {
			t.Fatal("not requested by person")
		}
		return []byte("small")
	}
	for _, key := range []string{"", "missing", "desktop", "paired"} {
		raw := []byte(`{"id":1,"do":"phone-thumbnail","key":"person","file":"secret.png"}`)
		b, ok := h.thumbnail(key, raw)
		var result struct{ OK struct{ Thumbnail []byte } }
		if !ok || json.Unmarshal(b, &result) != nil || (string(result.OK.Thumbnail) == "small") != (key == "paired") {
			t.Fatal(key)
		}
		if on, _ := sift(raw); on != nil {
			t.Fatal("forwarded to command line")
		}
	}
	if calls != 1 {
		t.Fatal(calls)
	}
	if out, _ := sift([]byte(`{"id":1,"do":"picture","file":"secret.png"}`)); out != nil {
		t.Fatal("original allowed")
	}
}

func TestPhoneMonthAndKin(t *testing.T) {
	for _, x := range []struct {
		raw string
		ok  bool
	}{
		{`{"id":3,"do":"phone-library","by":"list","kind":"2026-10"}`, true},
		{`{"id":3,"do":"phone-library","by":"list","kind":"2026-13"}`, false},
		{`{"id":3,"do":"phone-edit","act":{"do":"pp-kin","id":"p","text":"yes"}}`, true},
		{`{"id":3,"do":"phone-edit","act":{"do":"pp-kin","id":"p","text":"other"}}`, false},
		{`{"id":3,"do":"act","act":{"do":"pp-kin","id":"p","text":"yes"}}`, false},
	} {
		got, _ := sift([]byte(x.raw))
		if (got != nil) != x.ok {
			t.Fatal(x.raw)
		}
	}
}
