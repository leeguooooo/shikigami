package pair

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/tailscale/tailcat"
	"tailscale.com/tailcfg"
	"tailscale.com/types/key"

	"github.com/leeguooooo/shikigami/app/desk"
)

// Store keeps a small secret. Load returns nothing when there is none.
type Store interface {
	Load() ([]byte, error)
	Save([]byte) error
}

// Phone is one that may connect: a phone, or another Mac of the user.
type Phone struct {
	Key   string    `json:"key"`
	Name  string    `json:"name"`
	Since time.Time `json:"since"`
	Mac   bool      `json:"mac,omitempty"`
	// Scope is what the user agreed to beyond what a phone may, and Agreed when.
	Scope  int       `json:"scope,omitempty"`
	Agreed time.Time `json:"agreed,omitzero"`
	// Seal is the key that a phone agrees with for the user, since Sealed.
	Seal   string    `json:"seal,omitempty"`
	Sealed time.Time `json:"sealed,omitzero"`
}

// All tells whether it may see and do everything.
func (p Phone) All() bool { return p.Mac && p.Scope >= Everything }

// A return marker can identify a stale entry after a new, user-approved
// pairing. It grants no access and retains neither addresses nor node keys.
type retiredMac struct {
	Digest string
	Marker string
}

type kept struct {
	Retired []retiredMac `json:"retired,omitempty"`
	Node    string       `json:"node"`
	Shared  string       `json:"shared"`
	// Region is the relay that the address names: it has to stay the same.
	Region int     `json:"region"`
	Phones []Phone `json:"phones"`
	// Name is the one that the user gave this Mac.
	Name string `json:"name,omitempty"`
	// Strict, once a phone was registered, for good: a tap is no yes any more to
	// what weighs, on any phone. See Host.greets.
	Strict bool `json:"strict,omitempty"`
}

// Asking is a phone that wants to be paired. Its name is its own claim: only
// the code says which one it is.
type Asking struct {
	Key, Name, Code string
	Mac             bool
}

// Status is what the settings show.
type Status struct {
	// Name is what the others call this Mac.
	Name   string
	Phones []Phone
	// Online has the keys of those connected now.
	Online map[string]bool
	// Link is there for a new phone to scan until Until.
	Link   string
	Until  time.Time
	Asking *Asking
	// Wants is the key of a paired Mac that asks to do everything.
	Wants string
	// Sealing is the phone whose seal waits for the user.
	Sealing *Sealing
}

// tunnel is what Host needs of tailcat.
type tunnel interface {
	Address() string
	Drop(key string)
	Close() error
}

// Host is the Mac's side.
type Host struct {
	Store Store
	// Name is what the phone calls this Mac.
	Name string
	// Service starts a service for one phone. Closing it ends the service.
	Service func() (io.ReadWriteCloser, error)
	// Changed is called, on any goroutine, after Status changed.
	Changed func()
	// Back is told where another Mac can be reached in turn, and answers with
	// the key that this one will come with. Gone is told that it unpaired. Both
	// are nil where no other Mac can be looked at.
	Back func(key, name, address, marker string) (mine string, err error)
	Gone func(key string)
	// Did is told, before it happens, what another Mac changes on this one: the
	// name of the step and nothing that was written or chosen. Nil keeps none.
	Did func(p Phone, what string)
	// Picture is one of the pictures of people that the service names, nil for
	// none. Only a Mac that may do everything gets them.
	Picture func(file string) []byte

	// Prove has the user prove that this Mac is theirs, before another one may do
	// everything on it. Without it none may.
	Prove func(name string) error

	// ProveSeal is the same before a phone may agree for the user. Asked finds a
	// request, Give is told of a yes that a phone signed, and Took that a phone,
	// or with an empty key every one, agrees to nothing any more. Without Give no
	// phone can.
	ProveSeal func(name string) error
	Asked     func(id string) (desk.Ask, bool)
	Give      func(a desk.Ask, choice string, by Phone) error
	Took      func(key string)
	// Renew takes a step of a sign-in to a chat app that a phone signed for.
	Renew func(app desk.App, step string) (desk.Joined, error)

	// listen is replaced in tests.
	listen func(ctx context.Context, h *Host, k *kept) (tunnel, error)
	now    func() time.Time

	life   sync.Mutex // held while the tunnel starts or ends
	mu     sync.Mutex
	kept   *kept
	tunnel tunnel
	until  time.Time
	shut   *time.Timer
	asking *asked
	// refused are the keys turned away since the link was opened.
	refused map[string]bool
	conns   map[string]net.Conn
	// wants is the Mac that asks for more until wantsTill, and asks when each
	// one did lately.
	wants     string
	wantsTill time.Time
	asks      map[string][]time.Time
	// sealed waits for the user, and slips are what phones may sign now.
	sealed   *Sealing
	sealAsks map[string][]time.Time
	// strict is as kept, also when it could not be written down.
	strict bool
	slips  map[string]slip
	// back is the sign-in to a chat app that a phone signed for last.
	back *goingBack
}

// asked outlives the connection of its phone: to answer in Lark, the user may
// leave the app on that very phone, and the system then stops it.
type asked struct {
	Asking
	*waiter
	heard time.Time // of the phone, last
}

// waiter is the connection that the answer goes to.
type waiter struct {
	answer chan bool
	gone   chan struct{} // closed when another one takes its place
}

func newWaiter() *waiter { return &waiter{make(chan bool, 1), make(chan struct{})} }

func NewHost(name string, store Store, service func() (io.ReadWriteCloser, error)) *Host {
	return &Host{Name: name, Store: store, Service: service, Changed: func() {}, listen: listen, now: time.Now, conns: map[string]net.Conn{}}
}

// Start lets the paired phones connect. Without any, nothing listens.
func (h *Host) Start(ctx context.Context) error {
	h.life.Lock()
	defer h.life.Unlock()
	if err := h.load(); err != nil {
		return err
	}
	h.mu.Lock()
	none := len(h.kept.Phones) == 0
	h.mu.Unlock()
	h.Changed()
	if none {
		return nil
	}
	return h.up(ctx)
}

func (h *Host) load() error {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.kept != nil {
		return nil
	}
	b, err := h.Store.Load()
	if err != nil {
		return err
	}
	k := &kept{}
	if len(b) > 0 {
		// Never start over by itself: that would unpair every phone.
		if err := json.Unmarshal(b, k); err != nil {
			return fmt.Errorf("the list of phones cannot be read: %w", err)
		}
	}
	h.kept = k
	return nil
}

// save is called with mu held.
func (h *Host) save(k kept) error {
	b, err := json.Marshal(k)
	if err != nil {
		return err
	}
	if err := h.Store.Save(b); err != nil {
		return err
	}
	h.kept = &k
	return nil
}

// up is called with life held.
func (h *Host) up(ctx context.Context) error {
	h.mu.Lock()
	on, k := h.tunnel != nil, *h.kept
	h.mu.Unlock()
	if on {
		return nil
	}
	t, err := h.listen(ctx, h, &k)
	if err != nil {
		return err
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	k.Name, k.Phones, k.Retired = h.kept.Name, h.kept.Phones, h.kept.Retired
	if err := h.save(k); err != nil {
		_ = t.Close()
		return err
	}
	h.tunnel = t
	return nil
}

// Close ends everything. Paired phones stay paired.
func (h *Host) Close() {
	h.CloseLink()
	h.life.Lock()
	defer h.life.Unlock()
	h.down()
}

// down is called with life held.
func (h *Host) down() {
	h.mu.Lock()
	t := h.tunnel
	h.tunnel = nil
	for _, c := range h.conns {
		_ = c.Close()
	}
	h.mu.Unlock()
	if t != nil {
		_ = t.Close()
	}
}

// OpenLink lets one new phone ask, for a while.
func (h *Host) OpenLink(ctx context.Context) error {
	h.life.Lock()
	defer h.life.Unlock()
	if err := h.load(); err != nil {
		return err
	}
	h.mu.Lock()
	full := len(h.kept.Phones) >= phonesMax
	h.mu.Unlock()
	if full {
		return fmt.Errorf("no more than %d phones", phonesMax)
	}
	if err := h.up(ctx); err != nil {
		return err
	}
	h.mu.Lock()
	h.until, h.refused = h.now().Add(openFor), map[string]bool{}
	if h.asking != nil && h.away() {
		h.asking = nil // its phone gave up, or never comes back
	}
	if h.shut != nil {
		h.shut.Stop()
	}
	h.shut = time.AfterFunc(openFor, h.CloseLink)
	h.mu.Unlock()
	h.Changed()
	return nil
}

// CloseLink stops new phones from asking, and turns away the one that does.
func (h *Host) CloseLink() {
	h.mu.Lock()
	h.closeLink()
	if h.asking != nil {
		h.asking.answer <- false
		h.asking = nil
	}
	h.mu.Unlock()
	h.Changed()
	go h.rest()
}

func (h *Host) closeLink() {
	h.until = time.Time{}
	if h.shut != nil {
		h.shut.Stop()
		h.shut = nil
	}
}

// rest stops listening when nobody could connect any more.
func (h *Host) rest() {
	h.life.Lock()
	defer h.life.Unlock()
	h.mu.Lock()
	idle := h.tunnel != nil && len(h.kept.Phones) == 0 && !h.open()
	h.mu.Unlock()
	if idle {
		h.down()
	}
}

// open is called with mu held.
func (h *Host) open() bool { return h.now().Before(h.until) }

func (h *Host) paired(key string) bool {
	for _, p := range h.kept.Phones {
		if p.Key == key {
			return true
		}
	}
	return false
}

// Answer is the user's word on the phone that asks. It names the key, so that
// it is never about another one than was on the screen. A yes from here is for
// what a phone may do: it can come from Lark, where a session could give it.
func (h *Host) Answer(key string, yes bool) error { return h.answer(key, yes, 0) }

// Admit is the yes that was given in the window of this app, where the user read
// that a Mac may do everything.
func (h *Host) Admit(key string) error {
	h.mu.Lock()
	name, all := "", false
	if a := h.asking; a != nil && a.Key == key {
		name, all = a.Name, a.Mac
	}
	h.mu.Unlock()
	if !all { // a phone gets no more than a phone may
		return h.answer(key, true, 0)
	}
	if err := h.prove(name); err != nil {
		return err
	}
	return h.answer(key, true, Everything)
}

func (h *Host) prove(name string) error {
	if h.Prove == nil {
		return desk.ErrNotOwner
	}
	return h.Prove(name)
}

func (h *Host) answer(key string, yes bool, scope int) error {
	h.mu.Lock()
	a := h.asking
	if a == nil || a.Key != key || (yes && !h.open()) {
		h.mu.Unlock()
		return errors.New("that phone no longer asks")
	}
	if yes {
		k := *h.kept
		p := Phone{Key: a.Key, Name: a.Name, Since: h.now(), Mac: a.Mac}
		if a.Mac && scope > 0 {
			p.Scope, p.Agreed = scope, p.Since
		}
		k.Phones = append(append([]Phone{}, k.Phones...), p)
		if err := h.save(k); err != nil {
			h.mu.Unlock()
			return err
		}
		h.closeLink() // a link pairs one phone
	} else {
		h.refused[key] = true
	}
	h.asking = nil
	a.answer <- yes
	h.mu.Unlock()
	h.Changed()
	return nil
}

// Let is the user's word, in the window of this app, on whether a paired Mac may
// do everything, which takes a proof. Its connection ends at once, and the next
// one is as they said.
func (h *Host) Let(key string, all bool) error {
	if all {
		for _, p := range h.Status().Phones {
			if p.Key == key && p.Mac {
				if err := h.prove(p.Name); err != nil {
					h.NotNow(key)
					return err
				}
			}
		}
	}
	h.mu.Lock()
	i := -1
	if h.kept != nil {
		i = slices.IndexFunc(h.kept.Phones, func(p Phone) bool { return p.Key == key && p.Mac })
	}
	if i < 0 {
		h.mu.Unlock()
		return errors.New("that Mac is not paired")
	}
	if h.wants == key {
		h.wants = ""
	}
	if h.kept.Phones[i].All() == all {
		h.mu.Unlock()
		h.Changed()
		return nil
	}
	k := *h.kept
	k.Phones = slices.Clone(k.Phones)
	k.Phones[i].Scope, k.Phones[i].Agreed = 0, time.Time{}
	if all {
		k.Phones[i].Scope, k.Phones[i].Agreed = Everything, h.now()
	}
	if err := h.save(k); err != nil {
		h.mu.Unlock()
		return err
	}
	if c := h.conns[key]; c != nil {
		_ = c.Close()
	}
	h.mu.Unlock()
	h.Changed()
	return nil
}

// NotNow leaves a Mac that asks for more as it is.
func (h *Host) NotNow(key string) {
	h.mu.Lock()
	if h.wants == key {
		h.wants = ""
	}
	h.mu.Unlock()
	h.Changed()
}

// want puts the question of a paired Mac to the user, not more often than
// asksMost times an hour. Only a click in this app answers it.
func (h *Host) want(key string) {
	h.mu.Lock()
	now := h.now()
	lately := slices.DeleteFunc(h.asks[key], func(t time.Time) bool { return now.Sub(t) >= time.Hour })
	i := slices.IndexFunc(h.kept.Phones, func(p Phone) bool { return p.Key == key && p.Mac && !p.All() })
	busy := h.wants != "" && now.Before(h.wantsTill)
	if i < 0 || busy || len(lately) >= asksMost {
		h.mu.Unlock()
		return
	}
	if h.asks == nil {
		h.asks = map[string][]time.Time{}
	}
	h.asks[key] = append(lately, now)
	h.wants, h.wantsTill = key, now.Add(openFor)
	h.mu.Unlock()
	h.Changed()
}

// scope is what a paired one may do now.
func (h *Host) scope(key string) int {
	h.mu.Lock()
	defer h.mu.Unlock()
	for _, p := range h.kept.Phones {
		if p.Key == key && p.Mac {
			return p.Scope
		}
	}
	return 0
}

// Remove unpairs a phone and ends its connection.
func (h *Host) Remove(key string) error { return h.remove(key, retiredMac{}) }

func (h *Host) remove(key string, old retiredMac) error {
	h.mu.Lock()
	if h.kept == nil {
		h.mu.Unlock()
		return nil
	}
	k := *h.kept
	if old.Marker != "" {
		k.Retired = []retiredMac{old}
		for _, r := range h.kept.Retired {
			if r.Digest != old.Digest && len(k.Retired) < phonesMax {
				k.Retired = append(k.Retired, r)
			}
		}
	}
	k.Phones = nil
	for _, p := range h.kept.Phones {
		if p.Key != key {
			k.Phones = append(k.Phones, p)
		}
	}
	if err := h.save(k); err != nil {
		h.mu.Unlock()
		return err
	}
	h.forgetSeal(key)
	if c := h.conns[key]; c != nil {
		_ = c.Close()
	}
	t := h.tunnel
	h.mu.Unlock()
	if h.Took != nil {
		h.Took(key)
	}
	if t != nil {
		t.Drop(key)
	}
	h.Changed()
	go h.rest()
	return nil
}

func (h *Host) Status() Status {
	h.mu.Lock()
	defer h.mu.Unlock()
	s := Status{Name: h.called(), Online: map[string]bool{}}
	if h.kept != nil {
		s.Phones = append(s.Phones, h.kept.Phones...)
	}
	for k := range h.conns {
		s.Online[k] = true
	}
	if h.open() && h.tunnel != nil {
		s.Link, s.Until = scheme+h.tunnel.Address(), h.until
	}
	if h.asking != nil {
		a := h.asking.Asking
		s.Asking = &a
	}
	if h.now().Before(h.wantsTill) && slices.ContainsFunc(s.Phones, func(p Phone) bool { return p.Key == h.wants }) {
		s.Wants = h.wants
	}
	if x := h.sealed; x != nil && h.now().Before(x.till) {
		at := *x
		s.Sealing = &at
	}
	return s
}

// called is the name of this Mac. It is called with mu held.
func (h *Host) called() string {
	if h.kept != nil && h.kept.Name != "" {
		return h.kept.Name
	}
	return h.Name
}

// Rename gives this Mac another name; an empty one takes it back.
func (h *Host) Rename(name string) error {
	if err := h.load(); err != nil {
		return err
	}
	h.mu.Lock()
	k := *h.kept
	if k.Name = ""; strings.TrimSpace(name) != "" {
		k.Name = nameOf(name)
	}
	err := h.save(k)
	h.mu.Unlock()
	h.Changed()
	return err
}

// address is where another Mac reaches this one. It listens from then on.
func (h *Host) address(ctx context.Context) (string, error) {
	h.life.Lock()
	defer h.life.Unlock()
	if err := h.load(); err != nil {
		return "", err
	}
	if err := h.up(ctx); err != nil {
		return "", err
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.tunnel.Address(), nil
}

// add lets in a Mac that the user has just paired with from here.
func (h *Host) add(p Phone) error {
	h.mu.Lock()
	if h.paired(p.Key) {
		h.mu.Unlock()
		return nil
	}
	if len(h.kept.Phones) >= phonesMax {
		h.mu.Unlock()
		return fmt.Errorf("no more than %d devices", phonesMax)
	}
	k := *h.kept
	k.Phones = append(append([]Phone{}, k.Phones...), p)
	err := h.save(k)
	h.mu.Unlock()
	h.Changed()
	return err
}

// own answers what another Mac asks of the app itself. Anything else, and
// everything from a phone, is not for it.
func (h *Host) own(key string, line []byte) (answer []byte, ours bool) {
	var m struct{ Do, Name, Address, Marker string }
	if json.Unmarshal(line, &m) != nil || (m.Do != "back" && m.Do != "bye" && m.Do != "more") || h.Back == nil {
		return nil, false
	}
	if !h.mac(key) {
		return nil, false
	}
	if m.Do == "more" {
		h.want(key)
		return []byte(`{"event":"asked"}`), true
	}
	if m.Do == "bye" {
		if err := h.Remove(key); err == nil && h.Gone != nil {
			h.Gone(key)
		}
		return nil, true
	}
	say := back{ID: new(int)}
	if _, ok := addressIn(scheme + m.Address); !ok {
		say.Error = "unknown"
	} else if mine, err := h.Back(key, nameOf(m.Name), m.Address, m.Marker); err != nil {
		say.Error = "failed"
	} else {
		say.OK.Key = mine
	}
	answer, _ = json.Marshal(say)
	return answer, true
}

// picture answers for the picture of somebody. There is always an answer.
func (h *Host) picture(line []byte) (answer []byte, ours bool) {
	var m struct {
		ID       json.RawMessage
		Do, File string
	}
	if json.Unmarshal(line, &m) != nil || m.Do != "picture" || len(m.ID) == 0 {
		return nil, false
	}
	var b []byte
	if h.Picture != nil {
		b = h.Picture(m.File)
	}
	answer, _ = json.Marshal(map[string]any{"id": m.ID, "ok": map[string]any{"picture": b}})
	return answer, true
}

// note passes on to Did what a line from another Mac changes.
func (h *Host) note(key string, line []byte) {
	var m struct {
		Do, Step string
		Act      struct{ Do string }
	}
	var all map[string]any
	if h.Did == nil || json.Unmarshal(line, &m) != nil || json.Unmarshal(line, &all) != nil || !desk.Changes(all) || looks[m.Act.Do] {
		return
	}
	h.mu.Lock()
	i := slices.IndexFunc(h.kept.Phones, func(p Phone) bool { return p.Key == key && p.Mac })
	var p Phone
	if i >= 0 {
		p = h.kept.Phones[i]
	}
	h.mu.Unlock()
	if i < 0 {
		return
	}
	what := m.Do
	switch m.Do {
	case "act":
		what = m.Act.Do
	case "shift":
		what = "shift " + m.Step
	}
	h.Did(p, what)
}

// mac tells whether that key is of a Mac that the user paired.
func (h *Host) mac(key string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return slices.ContainsFunc(h.kept.Phones, func(p Phone) bool { return p.Key == key && p.Mac })
}

// allow says whether a phone may reach this Mac at all.
func (h *Host) allow(key string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.kept != nil && (h.paired(key) || h.open())
}

// serve is one connection. The tunnel vouches for the key.
func (h *Host) serve(c net.Conn, key string) {
	defer c.Close()
	if !h.allow(key) { // it was admitted while a link was open
		return
	}
	in := bufio.NewScanner(c)
	in.Buffer(nil, lineMax)
	_ = c.SetReadDeadline(time.Now().Add(patience))
	var g greeting
	if !in.Scan() || json.Unmarshal(in.Bytes(), &g) != nil {
		return
	}
	say := func(v verdict) error {
		h.mu.Lock()
		v.Mac, v.Name = version, h.called()
		h.mu.Unlock()
		b, _ := json.Marshal(v)
		_ = c.SetWriteDeadline(time.Now().Add(patience))
		_, err := c.Write(append(b, '\n'))
		return err
	}
	if g.Phone != version {
		_ = say(verdict{})
		return
	}
	h.mu.Lock()
	known := h.paired(key)
	h.mu.Unlock()
	if !known {
		code, w := h.ask(key, nameOf(g.Name), g.Mac)
		if w == nil {
			_ = say(verdict{})
			return
		}
		wait := verdict{Code: code, Beats: true}
		if say(wait) != nil {
			h.left(w)
			return
		}
		_ = c.SetReadDeadline(time.Now().Add(openFor + patience)) // the link ends before
		left := make(chan struct{})
		go func() {
			defer close(left)
			for in.Scan() {
				h.hears(w)
				if say(wait) != nil {
					return
				}
			}
		}()
		select {
		case yes := <-w.answer:
			_ = say(verdict{Paired: yes})
		case <-w.gone:
		case <-left:
			h.left(w)
		}
		return // a paired phone connects anew
	}
	h.mu.Lock()
	if !h.paired(key) {
		h.mu.Unlock()
		return
	}
	if old := h.conns[key]; old != nil {
		_ = old.Close() // the phone came back by another way
	}
	h.conns[key] = c
	h.mu.Unlock()
	h.Changed()
	defer func() {
		h.mu.Lock()
		if h.conns[key] == c {
			delete(h.conns, key)
		}
		h.mu.Unlock()
		h.Changed()
	}()
	yes := verdict{Paired: true}
	if g.Mac && h.mac(key) {
		yes.Scope, yes.Most, yes.Pack = min(h.scope(key), g.Scope), Everything, g.Pack
	}
	if say(yes) != nil {
		return
	}
	if to, err := newOut(c, yes.Pack); err == nil {
		h.relay(c, in, to, key, yes.Scope >= Everything)
	}
}

// ask puts the question to the user, once for a phone that comes back.
func (h *Host) ask(key, name string, mac bool) (string, *waiter) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if !h.open() || h.refused[key] {
		return "", nil
	}
	if a := h.asking; a != nil {
		if a.Key != key && !h.away() {
			return "", nil
		}
		close(a.gone)
		if a.Key == key {
			a.waiter, a.heard = newWaiter(), h.now()
			return a.Code, a.waiter
		}
	}
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", nil
	}
	h.asking = &asked{Asking{Key: key, Name: name, Code: fmt.Sprintf("%06d", n), Mac: mac}, newWaiter(), h.now()}
	go h.Changed()
	return h.asking.Code, h.asking.waiter
}

// away says whether the phone that asks has not been heard of lately. Another
// one may then take its place. It is called with mu held.
func (h *Host) away() bool { return h.now().Sub(h.asking.heard) > patience }

func (h *Host) hears(w *waiter) { h.heard(w, h.now()) }

// left keeps the question for the phone to come back to.
func (h *Host) left(w *waiter) { h.heard(w, time.Time{}) }

func (h *Host) heard(w *waiter, at time.Time) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.asking != nil && h.asking.waiter == w {
		h.asking.heard = at
	}
}

// relay joins a phone with a service of its own, so that a question is only
// ever answered by the device that it was put to. all: it is a Mac that may do
// everything. When the user changes that, the connection ends.
func (h *Host) relay(c net.Conn, in *bufio.Scanner, to *out, key string, all bool) {
	svc, err := h.Service()
	if err != nil {
		return
	}
	defer svc.Close()
	say := to.line
	go func() {
		defer c.Close()
		out := bufio.NewScanner(svc)
		out.Buffer(nil, 16<<20)
		for out.Scan() {
			if say(out.Bytes()) != nil {
				return
			}
		}
	}()
	for {
		_ = c.SetReadDeadline(time.Now().Add(patience))
		if !in.Scan() {
			return
		}
		answer, ours := h.own(key, in.Bytes())
		if !ours {
			answer, ours = h.seals(key, in.Bytes())
		}
		if !ours && all {
			answer, ours = h.picture(in.Bytes())
		}
		var on []byte
		if !ours && all {
			on = wide(in.Bytes())
		}
		if !ours && on == nil && h.mac(key) {
			on = shift(in.Bytes())
		}
		if !ours && on == nil {
			on, answer = sift(in.Bytes())
			if on != nil {
				on = h.greets(key, on)
			}
		}
		if ours && answer == nil {
			return
		}
		if answer != nil {
			err = say(answer)
		} else {
			h.note(key, on)
			_, err = svc.Write(append(on, '\n'))
		}
		if err != nil {
			return
		}
	}
}

// nameOf is what a device calls itself, fit to be shown.
func nameOf(s string) string {
	s = strings.TrimSpace(strings.Map(func(r rune) rune {
		if !unicode.IsPrint(r) {
			return -1
		}
		return r
	}, s))
	if r := []rune(s); len(r) > 40 {
		s = string(r[:40])
	}
	if s == "" {
		s = "?"
	}
	return s
}

type cat struct{ *tailcat.Server }

func (t cat) Address() string { return string(t.TailcatAddr()) }
func (t cat) Drop(k string) {
	var n key.NodePublic
	if n.UnmarshalText([]byte(k)) == nil {
		t.DisconnectClient(n)
	}
}

// listen starts tailcat with the keys in k, and puts new ones there if it has
// none.
func listen(ctx context.Context, h *Host, k *kept) (tunnel, error) {
	node, shared := key.NewNode(), tailcat.NewPresharedKey()
	if k.Node != "" {
		if err := errors.Join(node.UnmarshalText([]byte(k.Node)), shared.UnmarshalText([]byte(k.Shared))); err != nil {
			return nil, err
		}
	}
	relays, err := tailcat.FetchDERPMap(ctx, tailcat.ExpandForServer)
	if err != nil {
		return nil, err
	}
	region := relays.Regions[tailcfg.DERPRegionID(k.Region)]
	if region == nil {
		id, err := tailcat.PickBestRegion(ctx, relays)
		if err != nil {
			return nil, err
		}
		if region = relays.Regions[id]; region == nil {
			return nil, errors.New("no relay answers")
		}
	}
	s := &tailcat.Server{Key: node, PresharedKey: shared, Region: region, Logf: func(string, ...any) {}}
	s.AllowClient = func(n key.NodePublic) bool { return h.allow(n.String()) }
	s.OnTCP = func(p uint16) func(net.Conn) {
		if p != port {
			return nil
		}
		return func(c net.Conn) {
			if n, ok := s.PeerKey(c.RemoteAddr()); ok {
				h.serve(c, n.String())
				return
			}
			_ = c.Close()
		}
	}
	a, err1 := node.MarshalText()
	b, err2 := shared.MarshalText()
	if err := errors.Join(err1, err2); err != nil {
		return nil, err
	}
	if err := s.StartContext(ctx); err != nil {
		return nil, err
	}
	k.Node, k.Shared, k.Region = string(a), string(b), int(region.RegionID)
	return cat{s}, nil
}
