package link

import (
	"context"
	"io"
	"os/exec"
)

// Open starts a service of its own, for a paired phone. Closing it ends it.
func Open() (io.ReadWriteCloser, error) {
	how, err := Installed()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancel(context.Background())
	cmd := how.command(ctx, "lark", "oncall", "app")
	in, err := cmd.StdinPipe()
	if err != nil {
		cancel()
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err == nil {
		err = cmd.Start()
	}
	if err != nil {
		cancel()
		return nil, err
	}
	return &child{out, in, cmd, cancel}, nil
}

type child struct {
	io.Reader
	in     io.WriteCloser
	cmd    *exec.Cmd
	cancel context.CancelFunc
}

func (c *child) Write(p []byte) (int, error) { return c.in.Write(p) }

func (c *child) Close() error {
	_ = c.in.Close()
	c.cancel()
	return c.cmd.Wait()
}
