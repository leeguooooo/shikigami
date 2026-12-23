package pair

import (
	"bufio"
	"context"
	"encoding/json"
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
}

type known struct {
	Node    string `json:"node"`
	Address string `json:"address"`
	Name    string `json:"name"`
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

// IsLink says whether a code that was scanned is one of ours.
func IsLink(s string) bool {
	s, ok := strings.CutPrefix(strings.TrimSpace(s), scheme)
	if !ok {
		return false
	}
	_, err := tailcat.ParseAddr(tailcat.Addr(s))
	return err == nil
}

// Pair asks the Mac behind a link to take this phone. It calls code with what
// both have to show, and waits for the user's answer over there. The Mac that
// was paired before stays until the new one agreed.
func (m *Mac) Pair(ctx context.Context, link, name string, code func(string)) error {
	if !IsLink(link) {
		return ErrLink
	}
	node, err := key.NewNode().MarshalText()
	if err != nil {
		return err
	}
	k := known{Node: string(node), Address: strings.TrimPrefix(strings.TrimSpace(link), scheme)}
	c, in, v, err := m.greet(ctx, k, name)
	if err != nil {
		return err
	}
	defer c.Close()
	if v.Code != "" {
		code(v.Code)
		stop := context.AfterFunc(ctx, func() { _ = c.Close() })
		defer stop()
		_ = c.SetReadDeadline(time.Now().Add(openFor))
		v = verdict{}
		if !in.Scan() {
			if ctx.Err() != nil {
				return ctx.Err()
			}
			return ErrRefused
		}
		if err := json.Unmarshal(in.Bytes(), &v); err != nil {
			return err
		}
	}
	if !v.Paired {
		return ErrRefused
	}
	k.Name = nameOf(v.Name)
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
