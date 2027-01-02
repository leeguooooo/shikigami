package link

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/leeguooooo/shikigami/app/desk"
)

func (c *Client) recall(ctx context.Context, m map[string]any, to any) error {
	m["do"] = "memory"
	got, err := c.call(ctx, m)
	if err != nil {
		return err
	}
	return json.Unmarshal(got.OK, to)
}

func (c *Client) Things(ctx context.Context, who string) (x desk.Things, err error) {
	err = c.recall(ctx, map[string]any{"who": who}, &x)
	return x, err
}

func (c *Client) Thing(ctx context.Context, id string) (x desk.Thing, err error) {
	err = c.recall(ctx, map[string]any{"matter": id}, &x)
	return x, err
}

func (c *Client) Around(ctx context.Context, kind, ref string) (x desk.Around, err error) {
	err = c.recall(ctx, map[string]any{"around": map[string]string{"kind": kind, "ref": ref}}, &x)
	return x, err
}

func (c *Client) Look(ctx context.Context, query string) (x desk.Hits, err error) {
	err = c.recall(ctx, map[string]any{"query": query, "map": true}, &x)
	return x, err
}

func (c *Client) Answer(ctx context.Context, query string) (x desk.Said, err error) {
	err = c.recall(ctx, map[string]any{"query": query, "answer": true}, &x)
	return x, err
}

func (c *Client) PhoneMatters(ctx context.Context, who, query string, from int) (x desk.Things, err error) {
	got, err := c.call(ctx, map[string]any{"do": "phone-memory", "key": who, "query": query, "from": from})
	if err != nil {
		return x, err
	}
	err = json.Unmarshal(got.OK, &x)
	return x, err
}

func (c *Client) Library(ctx context.Context, by, key, kind, query string, from int) (x desk.LibraryPage, err error) {
	got, err := c.call(ctx, map[string]any{"do": "phone-library", "by": by, "key": key, "kind": kind, "query": query, "from": from})
	if err != nil {
		return x, err
	}
	return readLibrary(by, got.OK)
}

func readLibrary(by string, data []byte) (x desk.LibraryPage, err error) {
	var target any
	switch by {
	case "list":
		target = &x.Things
	case "detail":
		target = &x.Thing
	case "map":
		target = &x.Around
	case "look":
		target = &x.Hits
	case "answer":
		target = &x.Said
	default:
		return x, errors.New("unknown phone library request")
	}
	err = json.Unmarshal(data, target)
	return x, err
}

func (c *Client) EditPhone(ctx context.Context, a desk.Action) (*desk.Question, error) {
	// Omitting text and explicitly clearing a field must stay distinct.
	act := map[string]string{"do": string(a.Do), "id": a.ID, "tag": a.Tag, "text": a.Text, "person": a.Person}
	got, err := c.call(ctx, map[string]any{"do": "phone-edit", "act": act})
	if err != nil {
		return nil, err
	}
	if got.Ask == nil {
		if len(got.OK) == 0 {
			return nil, desk.ErrExpired
		}
		return nil, nil
	}
	if got.Ask.Question == "" {
		return nil, desk.ErrExpired
	}
	if got.Ask.Name != "" {
		a.Name = got.Ask.Name
	}
	return &desk.Question{PhoneEdit: true, ID: got.Ask.Question, Action: a, Detail: got.Ask.Detail}, nil
}

func (c *Client) HistoryThings(ctx context.Context, who string, span desk.MemoryRange) (x desk.HistoryPage, err error) {
	err = c.recall(ctx, map[string]any{"who": who, "history": span}, &x)
	return x, err
}
