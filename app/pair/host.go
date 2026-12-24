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
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/tailscale/tailcat"
	"tailscale.com/tailcfg"
	"tailscale.com/types/key"
)

// Store keeps a small secret. Load returns nothing when there is none.
type Store interface {
	Load() ([]byte, error)
	Save([]byte) error
}

// Phone is one that may connect.
type Phone struct {
	Key   string    `json:"key"`
	Name  string    `json:"name"`
	Since time.Time `json:"since"`
}

type kept struct {
	Node   string `json:"node"`
	Shared string `json:"shared"`
	// Region is the relay that the address names: it has to stay the same.
	Region int     `json:"region"`
	Phones []Phone `json:"phones"`
}

// Asking is a phone that wants to be paired. Its name is its own claim: only
// the code says which one it is.
type Asking struct{ Key, Name, Code string }

// Status is what the settings show.
type Status struct {
	Phones []Phone
	// Online has the keys of those connected now.
	Online map[string]bool
	// Link is there for a new phone to scan until Until.
	Link   string
	Until  time.Time
	Asking *Asking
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
	k.Phones = h.kept.Phones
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
// it is never about another one than was on the screen.
func (h *Host) Answer(key string, yes bool) error {
	h.mu.Lock()
	a := h.asking
	if a == nil || a.Key != key || (yes && !h.open()) {
		h.mu.Unlock()
		return errors.New("that phone no longer asks")
	}
	if yes {
		k := *h.kept
		k.Phones = append(append([]Phone{}, k.Phones...), Phone{Key: a.Key, Name: a.Name, Since: h.now()})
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

// Remove unpairs a phone and ends its connection.
func (h *Host) Remove(key string) error {
	h.mu.Lock()
	if h.kept == nil {
		h.mu.Unlock()
		return nil
	}
	k := *h.kept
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
	if c := h.conns[key]; c != nil {
		_ = c.Close()
	}
	t := h.tunnel
	h.mu.Unlock()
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
	s := Status{Online: map[string]bool{}}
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
	return s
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
		v.Mac, v.Name = version, h.Name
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
		code, w := h.ask(key, nameOf(g.Name))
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
	if say(verdict{Paired: true}) == nil {
		h.relay(c, in)
	}
}

// ask puts the question to the user, once for a phone that comes back.
func (h *Host) ask(key, name string) (string, *waiter) {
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
	h.asking = &asked{Asking{Key: key, Name: name, Code: fmt.Sprintf("%06d", n)}, newWaiter(), h.now()}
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
// ever answered by the device that it was put to.
func (h *Host) relay(c net.Conn, in *bufio.Scanner) {
	svc, err := h.Service()
	if err != nil {
		return
	}
	defer svc.Close()
	var mu sync.Mutex
	say := func(b []byte) error {
		mu.Lock()
		defer mu.Unlock()
		_ = c.SetWriteDeadline(time.Now().Add(patience))
		_, err := c.Write(append(b, '\n'))
		return err
	}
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
		on, answer := sift(in.Bytes())
		if answer != nil {
			err = say(answer)
		} else {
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
