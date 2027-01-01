package pair

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"io"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

type given struct{ ask, choice, by string }

type sealBench struct {
	*testing.T
	h     *Host
	w     *wires
	asks  map[string]desk.Ask
	gave  []given
	took  []string
	proof error
	open  []io.Closer
	lines []*lasting
}

// lasting is a phone that connects anew when the Mac ends its connection.
type lasting struct {
	io.ReadWriter
	again func() io.ReadWriter
}

func sealed(t *testing.T) *sealBench {
	b := &sealBench{T: t, asks: map[string]desk.Ask{
		"site": {ID: "site", From: "atlas-7", Text: "sign in", Site: desk.LoginAsk{Login: desk.Login{Host: "app.example.com", Manager: "bitwarden", Item: "i1", Name: "ex***"}, Project: "Atlas", Why: "the log"}},
		"work": {ID: "work", From: "atlas-7", Text: "Delete the old backups"},
		"kind": {ID: "kind", From: "atlas-7", Text: "Deploy 1.4", Same: desk.Routine{Project: "Atlas", Text: "deploy to staging"}},
	}}
	b.h, b.w = setup(t)
	b.h.ProveSeal = func(string) error { return b.proof }
	b.h.Asked = func(id string) (desk.Ask, bool) { a, ok := b.asks[id]; return a, ok }
	b.h.Give = func(a desk.Ask, choice string, by Phone) error {
		b.gave = append(b.gave, given{a.ID, choice, by.Name})
		if text, _, ok := desk.SameOf(choice); ok && strings.Contains(text, "delete") {
			return desk.ErrNever
		}
		return nil
	}
	b.h.Took = func(key string) { b.took = append(b.took, key) }
	return b
}

// one pairs a phone and returns its connection.
func (b *sealBench) one() io.ReadWriter {
	b.Helper()
	open(b.T, b.h)
	m := phone(b.w)
	if err := join(b.T, b.h, m, true); err != nil {
		b.Fatal(err)
	}
	dial := func() io.ReadWriter {
		c, err := m.Dial(b.Context())
		if err != nil {
			b.Fatal(err)
		}
		b.open = append(b.open, c)
		return c
	}
	l := &lasting{dial(), dial}
	b.lines = append(b.lines, l)
	return l
}

// back lets all phones connect anew.
func (b *sealBench) back() {
	synctest.Wait()
	for _, l := range b.lines {
		l.ReadWriter = l.again()
	}
}

// end lets all goroutines go.
func (b *sealBench) end() {
	for _, c := range b.open {
		_ = c.Close()
	}
	b.h.Close()
}

func (b *sealBench) do(c io.ReadWriter, m map[string]any) (ok map[string]string, why string) {
	b.Helper()
	m["id"] = 1
	line, _ := json.Marshal(m)
	var got struct {
		OK    map[string]string
		Error string
	}
	if err := json.Unmarshal([]byte(talk(b.T, c, string(line))), &got); err != nil {
		b.Fatal(err)
	}
	return got.OK, got.Error
}

func aKey(t *testing.T) (*ecdsa.PrivateKey, []byte) {
	k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := k.PublicKey.Bytes()
	if err != nil {
		t.Fatal(err)
	}
	return k, raw
}

func (b *sealBench) register(c io.ReadWriter, key []byte) {
	b.Helper()
	if got, why := b.do(c, map[string]any{"do": "seal", "key": key, "first": true}); got["state"] != "wait" {
		b.Fatal(got, why)
	}
	first := !b.h.strict && !b.h.kept.Strict
	if err := b.h.Seal(SealCode(key), true); err != nil {
		b.Fatal(err)
	}
	if first {
		b.back()
	}
	if got, why := b.do(c, map[string]any{"do": "seal", "key": key}); got["state"] != "on" {
		b.Fatal(got, why)
	}
}

func (b *sealBench) slip(c io.ReadWriter, ask string) desk.Slip {
	b.Helper()
	got, why := b.do(c, map[string]any{"do": "slip", "ask": ask})
	var x desk.Slip
	if err := json.Unmarshal([]byte(got["slip"]), &x); err != nil {
		b.Fatal(why, err)
	}
	x.Raw = got["slip"]
	return x
}

func (b *sealBench) sign(c io.ReadWriter, k *ecdsa.PrivateKey, nonce, text, signed, choice string) string {
	b.Helper()
	sum := sha256.Sum256(Sealed(text, signed))
	sig, err := ecdsa.SignASN1(rand.Reader, k, sum[:])
	if err != nil {
		b.Fatal(err)
	}
	_, why := b.do(c, map[string]any{"do": "sign", "nonce": nonce, "choice": choice, "sig": sig})
	return why
}

// A phone agrees only after the user let it on the Mac, and only to what they
// read, once.
func TestSeal(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		c := b.one()
		k, raw := aKey(t)
		if _, why := b.do(c, map[string]any{"do": "slip", "ask": "site"}); why != "readonly" {
			t.Errorf("a phone that is not registered: %q", why)
		}
		if got, _ := b.do(c, map[string]any{"do": "seal", "key": raw}); got["state"] != "no" || b.h.Status().Sealing != nil {
			t.Error("a look puts it to the user")
		}
		b.do(c, map[string]any{"do": "seal", "key": raw, "first": true})
		if x := b.h.Status().Sealing; x == nil || x.Code != SealCode(raw) || x.Name != "Phone of mine" {
			t.Fatalf("the Mac shows %+v", x)
		}
		// Whoever sits there cannot prove it, says no, or looks at another code.
		b.proof = desk.ErrNotOwner
		if err := b.h.Seal(SealCode(raw), true); err != desk.ErrNotOwner {
			t.Error(err)
		}
		b.proof = nil
		if err := b.h.Seal("0000 0000 0000", true); err != desk.ErrGone {
			t.Error(err)
		}
		if err := b.h.Seal(SealCode(raw), false); err != nil {
			t.Error(err)
		}
		if got, _ := b.do(c, map[string]any{"do": "seal", "key": raw}); got["state"] != "no" {
			t.Error("a no is none:", got)
		}
		b.register(c, raw)

		x := b.slip(c, "site")
		if x.Ask != "site" || x.Site == nil || x.Site.Host != "app.example.com" || x.Why != "the log" || x.Mac != "Studio" || x.Phone != b.h.Status().Phones[0].Key {
			t.Errorf("to sign: %+v", x)
		}
		if why := b.sign(c, k, x.Nonce, x.Raw, "once", "once"); why != "" {
			t.Fatal(why)
		}
		if len(b.gave) != 1 || b.gave[0] != (given{"site", "once", "Phone of mine"}) {
			t.Fatal(b.gave)
		}
		if why := b.sign(c, k, x.Nonce, x.Raw, "once", "once"); why != "expired" {
			t.Errorf("the same again: %q", why)
		}
		other, _ := aKey(t)
		for name, try := range map[string]func(x desk.Slip) string{
			"another choice": func(x desk.Slip) string { return b.sign(c, k, x.Nonce, x.Raw, "once", "project") },
			"another text": func(x desk.Slip) string {
				return b.sign(c, k, x.Nonce, strings.Replace(x.Raw, "Delete", "Keep", 1), "once", "once")
			},
			"another key": func(x desk.Slip) string { return b.sign(c, other, x.Nonce, x.Raw, "once", "once") },
		} {
			x := b.slip(c, "work")
			if why := try(x); why != "notowner" {
				t.Errorf("%s: %q", name, why)
			}
			if why := b.sign(c, k, x.Nonce, x.Raw, "once", "once"); why != "expired" {
				t.Errorf("%s, and then right: %q", name, why)
			}
		}
		x = b.slip(c, "work")
		b.h.now = func() time.Time { return time.Now().Add(slipFor) }
		if why := b.sign(c, k, x.Nonce, x.Raw, "once", "once"); why != "expired" {
			t.Errorf("too late: %q", why)
		}
		b.h.now = time.Now
		if len(b.gave) != 1 {
			t.Error(b.gave)
		}
		// A changed face makes another key: it has to be let anew.
		k2, raw2 := aKey(t)
		if got, _ := b.do(c, map[string]any{"do": "seal", "key": raw2}); got["state"] != "no" {
			t.Error(got)
		}
		b.register(c, raw2)
		x = b.slip(c, "work")
		if why := b.sign(c, k, x.Nonce, x.Raw, "once", "once"); why != "notowner" {
			t.Errorf("the old key: %q", why)
		}
		// Taken back while something waits to be signed.
		x = b.slip(c, "work")
		if err := b.h.Unseal(""); err != nil || len(b.took) != 1 || b.h.Status().Phones[0].Seal != "" {
			t.Error(err, b.took)
		}
		if why := b.sign(c, k2, x.Nonce, x.Raw, "once", "once"); why != "expired" {
			t.Errorf("after it was taken back: %q", why)
		}
	})
}

// All work of a kind: the phone signs its text and its end.
func TestSealForAKindOfWork(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		c := b.one()
		k, raw := aKey(t)
		b.register(c, raw)
		if x := b.slip(c, "work"); x.Same != nil {
			t.Error("offered where the session did not propose it")
		}
		x, end := b.slip(c, "kind"), time.Now().Add(24*time.Hour)
		if x.Same == nil || *x.Same != b.asks["kind"].Same {
			t.Fatalf("%+v", x.Same)
		}
		if why := b.sign(c, k, x.Nonce, x.Raw, desk.ForSame("deploy to staging", end), desk.ForSame("deploy to staging", end.Add(time.Hour))); why != "notowner" {
			t.Errorf("another end: %q", why)
		}
		wide := desk.ForSame("deploy and delete", end)
		x = b.slip(c, "kind")
		if why := b.sign(c, k, x.Nonce, x.Raw, wide, wide); why != "never" {
			t.Errorf("%q", why)
		}
		all := desk.ForSame("deploy to staging", end)
		x = b.slip(c, "kind")
		if why := b.sign(c, k, x.Nonce, x.Raw, all, all); why != "" || b.gave[len(b.gave)-1].choice != all {
			t.Error(why, b.gave)
		}
	})
}

// What one phone was given is of no use to another, and neither is a Mac's.
func TestSealOfOthers(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		one, two := b.one(), b.one()
		k, raw := aKey(t)
		k2, raw2 := aKey(t)
		b.register(one, raw)
		b.do(two, map[string]any{"do": "seal", "key": raw2, "first": true})
		if _, why := b.do(one, map[string]any{"do": "seal", "key": raw2, "first": true}); why != "busy" {
			t.Errorf("one in the place of the other: %q", why)
		}
		if err := b.h.Seal(SealCode(raw2), true); err != nil {
			t.Fatal(err)
		}
		x := b.slip(one, "work")
		if why := b.sign(two, k2, x.Nonce, x.Raw, "once", "once"); why != "expired" {
			t.Error(why)
		}
		if why := b.sign(one, k, x.Nonce, x.Raw, "once", "once"); why != "" {
			t.Errorf("the other's try used it up: %q", why)
		}
		// Removed on the Mac: nothing is left of it.
		key := b.h.Status().Phones[0].Key
		if err := b.h.Remove(key); err != nil || len(b.took) != 1 || b.took[0] != key {
			t.Error(err, b.took)
		}
		b.h.mu.Lock()
		b.h.kept.Phones[0].Mac = true
		mac := b.h.kept.Phones[0].Key
		b.h.mu.Unlock()
		if _, ours := b.h.seals(mac, []byte(`{"id":1,"do":"slip","ask":"work"}`)); !ours || b.h.sealable(mac) {
			t.Error("a Mac agrees like a phone")
		}
	})
}

// A phone that was lost before any was registered cannot tap a yes of weight
// either.
func TestLostBeforeSealed(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		c := b.one()
		if err := b.h.Unseal(""); err != nil {
			t.Error(err)
		}
		b.back()
		if got := talk(t, c, `{"id":1,"do":"hello","protocol":1}`); !strings.Contains(got, `"seal":true`) {
			t.Error(got)
		}
	})
}

type shut struct{ memory }

func (*shut) Save([]byte) error { return io.ErrClosedPipe }

// A lost phone agrees to nothing any more, also when the keychain is locked.
func TestUnsealWithoutKeychain(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		c := b.one()
		_, raw := aKey(t)
		b.register(c, raw)
		kept := b.h.Store
		b.h.Store = &shut{}
		if err := b.h.Unseal(""); err == nil {
			t.Error("says that it was written down")
		}
		if _, why := b.do(c, map[string]any{"do": "slip", "ask": "work"}); why != "readonly" {
			t.Errorf("still agrees: %q", why)
		}
		b.h.Store = kept
		if err := b.h.Unseal(""); err != nil {
			t.Error(err)
		}
	})
}

// A phone that asks again and again does not keep the Mac busy.
func TestSealAsksFewTimes(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		c := b.one()
		for i := range sealsMost + 1 {
			_, raw := aKey(t)
			_, why := b.do(c, map[string]any{"do": "seal", "key": raw, "first": true})
			if (why == "busy") != (i == sealsMost) {
				t.Errorf("%d: %q", i, why)
			}
			_ = b.h.Seal(SealCode(raw), false)
		}
	})
}

// The service hears that yeses of weight are signed only where they can be, and
// only once a phone was registered: nobody loses the tap by an update.
func TestSealGreeting(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		c, other := b.one(), b.one() // the other knows nothing of seals
		hello := `{"id":1,"do":"hello","protocol":1,"seal":false}`
		says := func(when, want string) {
			t.Helper()
			for _, x := range []io.ReadWriter{c, other} {
				if got := talk(t, x, hello); !strings.Contains(got, `"seal":`+want) {
					t.Errorf("%s: %s", when, got)
				}
			}
		}
		says("before", `"soon"`)
		_, raw := aKey(t)
		b.do(c, map[string]any{"do": "seal", "key": raw, "first": true})
		if err := b.h.Seal(SealCode(raw), false); err != nil {
			t.Error(err)
		}
		says("after a no", `"soon"`)
		b.register(c, raw) // which ends both connections
		says("registered", "true")
		if err := b.h.Unseal(b.h.Status().Phones[0].Key); err != nil {
			t.Error(err)
		}
		says("taken back", "true")
		if err := b.h.Remove(b.h.Status().Phones[0].Key); err != nil {
			t.Error(err)
		}
		c = other
		says("removed", "true")
		b.h.mu.Lock()
		b.h.kept, b.h.strict = nil, false // opened anew
		b.h.mu.Unlock()
		if err := b.h.load(); err != nil || !b.h.kept.Strict {
			t.Error("forgotten", err)
		}
		b.h.mu.Lock()
		b.h.Give = nil
		b.h.mu.Unlock()
		if got := talk(t, c, hello); strings.Contains(got, "seal") {
			t.Error("said on a Mac that cannot:", got)
		}
	})
}

// A phone that signed for it can go on with one sign-in to a chat app: no other
// app, no other phone, not for long, and each try is signed for anew.
func TestSignInAgain(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := sealed(t)
		defer b.end()
		steps := make(chan string, 20)
		b.h.Renew = func(app desk.App, step string) (desk.Joined, error) {
			steps <- string(app) + " " + step
			return desk.Joined{Next: "wait", Code: "ABCD"}, nil
		}
		b.asks["back:lark"] = desk.Ask{ID: "back:lark", Back: desk.Lark}
		one, two := b.one(), b.one()
		k, raw := aKey(t)
		how := func(c io.ReadWriter, app string, stop bool) string {
			t.Helper()
			line, _ := json.Marshal(map[string]any{"id": 1, "do": "renew", "app": app, "stop": stop})
			var got struct {
				OK    desk.Joined
				Error string
			}
			if err := json.Unmarshal([]byte(talk(t, c, string(line))), &got); err != nil {
				t.Fatal(err)
			}
			return got.OK.Code + got.Error
		}
		if _, why := b.do(one, map[string]any{"do": "slip", "ask": "back:lark"}); why != "readonly" {
			t.Errorf("before it is registered: %q", why)
		}
		b.register(one, raw)
		if got := how(one, "lark", false); got != "gone" {
			t.Errorf("nothing was signed for: %q", got)
		}
		sign := func() {
			t.Helper()
			x := b.slip(one, "back:lark")
			if x.Back != desk.Lark {
				t.Fatal(x)
			}
			if why := b.sign(one, k, x.Nonce, x.Raw, "once", "once"); why != "" {
				t.Fatal(why)
			}
		}
		sign()
		if a, b, c := how(one, "lark", false), how(one, "slack", false), how(two, "lark", false); a != "ABCD" || b != "gone" || c != "gone" {
			t.Errorf("%q, another app %q, another phone %q", a, b, c)
		}
		if a, b := how(one, "lark", true), how(one, "lark", false); a != "ABCD" || b != "gone" {
			t.Errorf("stopped: %q, %q", a, b)
		}
		sign()
		b.h.mu.Lock()
		b.h.back.till = b.h.now()
		b.h.mu.Unlock()
		if got := how(one, "lark", false); got != "gone" {
			t.Errorf("much later: %q", got)
		}
		sign()
		if err := b.h.Unseal(""); err != nil {
			t.Fatal(err)
		}
		synctest.Wait()
		if got := how(one, "lark", false); got != "gone" {
			t.Errorf("a phone that was lost: %q", got)
		}
		close(steps)
		var all []string
		for x := range steps {
			all = append(all, x)
		}
		if got := strings.Join(all, ", "); got != "lark wait, lark stop, lark stop" {
			t.Error(got)
		}
	})
}
