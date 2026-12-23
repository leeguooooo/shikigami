package link

import (
	"context"
	"io"
	"net"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// A lost connection shows after the grace, though dialling again hangs.
func TestFarIsLost(t *testing.T) {
	c := New()
	c.Waits, c.Grace = []time.Duration{time.Millisecond}, 50*time.Millisecond
	conns := make(chan net.Conn, 1)
	first := true
	c.Dial = func(ctx context.Context) (io.ReadWriteCloser, error) {
		if !first {
			<-ctx.Done()
			return nil, ctx.Err()
		}
		first = false
		here, there := net.Pipe()
		go func() {
			b := make([]byte, 1000)
			_, _ = there.Read(b)
			_, _ = there.Write([]byte(`{"id":1,"ok":{"protocol":1,"can":["pause"]}}` + "\n" + `{"event":"state","state":{"version":"1"}}` + "\n"))
			conns <- there
		}()
		return here, nil
	}
	changed := make(chan struct{}, 100)
	c.Watch(func() { changed <- struct{}{} })
	c.Start()
	defer c.Close()
	there := <-conns
	if x, err := c.Load(within(t)); err != nil || x.Version != "1" {
		t.Fatal(x, err)
	}
	_ = there.Close()
	for {
		if _, err := c.Load(within(t)); err == desk.Far {
			return
		}
		select {
		case <-changed:
		case <-time.After(5 * time.Second):
			t.Fatal("still shows what is old")
		}
	}
}
