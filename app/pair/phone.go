package pair

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"strings"
	"sync"
	"time"

	"github.com/tailscale/tailcat"
	"tailscale.com/types/key"
)

// Mac is the phone's side: the one Mac it is paired with.
type Mac struct {
	Store Store

	// dial is replaced in tests.
	dial func(ctx context.Context, address, node string) (net.Conn, error)
	mu   sync.Mutex
	// waits is the connection on which an answer is due.
	waits net.Conn
}

type known struct {
	Node    string `json:"node"`
	Address string `json:"address"`
	Name    string `json:"name"`
	// Next is a Mac that has not agreed yet.
	Next *known `json:"next,omitempty"`
}

func NewMac(store Store) *Mac { return &Mac{Store: store, dial: dial} }

func (m *Mac) load() (k known, err error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	b, err := m.Store.Load()
	if err == nil && len(b) > 0 {
		err = json.Unmarshal(b, &k)
	}
	return k, err
}

// Name is that of the Mac, and whether there is one.
func (m *Mac) Name() (name string, paired bool) {
	k, err := m.load()
	return k.Name, err == nil && k.Address != ""
}

// Forget unpairs the phone here. The Mac keeps it on its list.
func (m *Mac) Forget() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.Store.Save(nil)
}

// IsLink says whether what was scanned, opened or pasted is one of ours.
func IsLink(s string) bool { _, ok := addressIn(s); return ok }

func addressIn(link string) (string, bool) {
	link = strings.TrimSpace(link)
	a, ok := strings.CutPrefix(link, scheme)
	if !ok {
		a, ok = strings.CutPrefix(link, page)
	}
	if !ok {
		return "", false
	}
	_, err := tailcat.ParseAddr(tailcat.Addr(a))
	return a, err == nil
}

// Pair asks the Mac behind a link to take this phone. It calls code with what
// both have to show, and waits for the user's answer over there, also when the
// connection ends meanwhile. The Mac that was paired before stays until the new
// one agreed.
func (m *Mac) Pair(ctx context.Context, link, name string, code func(string)) error {
	address, ok := addressIn(link)
	if !ok {
		return ErrLink
	}
	old, err := m.load()
	if err != nil {
		return err
	}
	// The system may have ended the app while the user agreed elsewhere: with
	// the same key, the Mac knows it again.
	k := known{Address: address}
	if old.Next != nil && old.Next.Address == address {
		k.Node = old.Next.Node
	} else {
		node, err := key.NewNode().MarshalText()
		if err != nil {
			return err
		}
		k.Node = string(node)
		old.Next = &k
		if err := m.save(old); err != nil {
			return err
		}
	}
	ctx, cancel := context.WithTimeout(ctx, openFor+patience) // the Mac's no comes first
	defer cancel()
	shown := ""
	for {
		v, err := m.wait(ctx, k, name, func(c string) {
			if c != shown {
				shown = c
				code(c)
			}
		})
		switch {
		case err == nil && v.Paired:
			return m.save(known{Node: k.Node, Address: k.Address, Name: nameOf(v.Name)})
		case err == nil:
			old.Next = nil
			return errors.Join(ErrRefused, m.save(old))
		case ctx.Err() != nil:
			return ctx.Err()
		case shown == "" || errors.Is(err, ErrVersion):
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Second):
		}
	}
}

// wait is one connection to a Mac that may have to ask its user first.
func (m *Mac) wait(ctx context.Context, k known, name string, code func(string)) (verdict, error) {
	reach, stop := context.WithTimeout(ctx, 20*time.Second)
	c, in, v, err := m.greet(reach, k, name)
	stop()
	if err != nil {
		return v, err
	}
	defer c.Close()
	defer context.AfterFunc(ctx, func() { _ = c.Close() })()
	m.mu.Lock()
	m.waits = c
	m.mu.Unlock()
	end := make(chan struct{})
	defer close(end)
	if v.Beats {
		go func() {
			for {
				select {
				case <-end:
					return
				case <-time.After(beat):
					_ = c.SetWriteDeadline(time.Now().Add(patience))
					if _, err := c.Write([]byte("{}\n")); err != nil {
						_ = c.Close()
						return
					}
				}
			}
		}()
	}
	quiet := openFor + patience
	if v.Beats {
		quiet = patience
	}
	for v.Code != "" {
		code(v.Code)
		_ = c.SetReadDeadline(time.Now().Add(quiet))
		if !in.Scan() {
			if in.Err() != nil {
				return v, in.Err()
			}
			return v, io.ErrUnexpectedEOF
		}
		v = verdict{}
		if err := json.Unmarshal(in.Bytes(), &v); err != nil {
			return v, err
		}
	}
	return v, nil
}

// Wake connects anew at once if it waits for an answer: what there was may have
// ended while the phone slept.
func (m *Mac) Wake() {
	m.mu.Lock()
	c := m.waits
	m.mu.Unlock()
	if c != nil {
		_ = c.Close()
	}
}

func (m *Mac) save(k known) error {
	b, err := json.Marshal(k)
	if err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.Store.Save(b)
}

// Dial connects to the Mac's service.
func (m *Mac) Dial(ctx context.Context) (io.ReadWriteCloser, error) {
	k, err := m.load()
	if err != nil {
		return nil, err
	}
	if k.Address == "" {
		return nil, ErrUnpaired
	}
	c, in, v, err := m.greet(ctx, k, "")
	if err != nil {
		return nil, err
	}
	if !v.Paired {
		_ = c.Close()
		return nil, ErrUnpaired
	}
	_ = c.SetDeadline(time.Time{})
	w := &wire{Conn: c, in: in, end: make(chan struct{})}
	go w.beat()
	return w, nil
}

func (m *Mac) greet(ctx context.Context, k known, name string) (net.Conn, *bufio.Scanner, verdict, error) {
	var v verdict
	c, err := m.dial(ctx, k.Address, k.Node)
	if err != nil {
		return nil, nil, v, err
	}
	fail := func(err error) (net.Conn, *bufio.Scanner, verdict, error) {
		_ = c.Close()
		return nil, nil, v, err
	}
	stop := context.AfterFunc(ctx, func() { _ = c.Close() })
	defer stop()
	_ = c.SetDeadline(time.Now().Add(patience))
	b, _ := json.Marshal(greeting{Phone: version, Name: name})
	if _, err := c.Write(append(b, '\n')); err != nil {
		return fail(err)
	}
	in := bufio.NewScanner(c)
	in.Buffer(nil, 16<<20)
	if !in.Scan() {
		if in.Err() != nil {
			return fail(in.Err())
		}
		return fail(io.ErrUnexpectedEOF)
	}
	if err := json.Unmarshal(in.Bytes(), &v); err != nil {
		return fail(err)
	}
	if v.Mac != version {
		return fail(ErrVersion)
	}
	return c, in, v, nil
}

// wire is a connection that notices when the other side is gone.
type wire struct {
	net.Conn
	in   *bufio.Scanner
	left []byte
	mu   sync.Mutex
	once sync.Once
	end  chan struct{}
}

func (w *wire) Read(p []byte) (int, error) {
	if len(w.left) == 0 {
		_ = w.SetReadDeadline(time.Now().Add(patience))
		if !w.in.Scan() {
			_ = w.Close()
			if w.in.Err() != nil {
				return 0, w.in.Err()
			}
			return 0, io.EOF
		}
		w.left = append(w.in.Bytes(), '\n')
	}
	n := copy(p, w.left)
	w.left = w.left[n:]
	return n, nil
}

func (w *wire) Write(p []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	_ = w.SetWriteDeadline(time.Now().Add(patience))
	return w.Conn.Write(p)
}

func (w *wire) Close() error {
	w.once.Do(func() { close(w.end) })
	return w.Conn.Close()
}

func (w *wire) beat() {
	for {
		select {
		case <-w.end:
			return
		case <-time.After(beat):
			if _, err := w.Write([]byte("{\"do\":\"ping\"}\n")); err != nil {
				_ = w.Close()
				return
			}
		}
	}
}

// line is a connection with a tunnel of its own. After a phone slept, or went
// from Wi-Fi to mobile, a new tunnel is quicker than an old one that recovers.
type line struct {
	net.Conn
	c *tailcat.Client
}

func (l line) Close() error {
	err := l.Conn.Close()
	_ = l.c.Close()
	return err
}

func dial(ctx context.Context, address, node string) (net.Conn, error) {
	var k key.NodePrivate
	if err := k.UnmarshalText([]byte(node)); err != nil {
		return nil, err
	}
	c := &tailcat.Client{Server: tailcat.Addr(address), Key: k, Logf: func(string, ...any) {}}
	conn, err := c.DialTCPPort(ctx, port)
	if err != nil {
		_ = c.Close()
		return nil, err
	}
	return line{conn, c}, nil
}
