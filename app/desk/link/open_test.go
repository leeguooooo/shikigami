package link

import (
	"bufio"
	"os"
	"strings"
	"testing"
	"time"
)

// A phone's own service answers, and ends with its connection.
func TestOpen(t *testing.T) {
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("SHIKIGAMI_BIN", self)
	t.Setenv("FAKE", "normal")
	c, err := Open()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c.Write([]byte(`{"id":1,"do":"hello","protocol":1}` + "\n")); err != nil {
		t.Fatal(err)
	}
	line, err := bufio.NewReader(c).ReadString('\n')
	if err != nil || !strings.HasPrefix(line, `{"id":1,"ok"`) {
		t.Fatalf("%q, %v", line, err)
	}
	done := make(chan struct{})
	go func() { _ = c.Close(); close(done) }()
	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatal("does not end")
	}
	if c.(*child).cmd.ProcessState == nil {
		t.Error("still runs")
	}
}
