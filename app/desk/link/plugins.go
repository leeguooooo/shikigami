package link

import (
	"context"
	"encoding/json"

	"github.com/leeguooooo/shikigami/app/desk"
)

func (c *Client) PluginResult(ctx context.Context, run string) (x desk.PluginResult, err error) {
	got, err := c.call(ctx, map[string]any{"do": "plugin", "run": run})
	if err != nil {
		return x, err
	}
	return x, json.Unmarshal(got.OK, &x)
}
