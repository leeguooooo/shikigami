package demo

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

func service(t *testing.T) (*Service, *time.Time) {
	now := time.Date(2026, 1, 2, 15, 0, 0, 0, time.UTC)
	d := New(Normal, "zh-Hans")
	d.Delay, d.Now = 0, func() time.Time { return now }
	if _, err := d.Load(context.Background()); err != nil {
		t.Fatal(err)
	}
	return d, &now
}

// What needs the user's yes does nothing until it has it.
func TestAsksFirst(t *testing.T) {
	ctx := context.Background()
	for _, a := range []desk.Action{
		{Do: desk.CoverAll}, {Do: desk.GoLive}, {Do: desk.TrustAll}, {Do: desk.Free}, {Do: desk.Learn}, {Do: desk.Forget}, {Do: desk.Appoint, ID: "all"}, {Do: desk.Grave, ID: "group:c2"},
		{Do: desk.Trust, ID: "c2"}, {Do: desk.Leave, ID: "c2"}, {Do: desk.Agree, ID: "a1"}, {Do: desk.Cover, ID: "o1"}, {Do: desk.Cover, ID: "c11"},
	} {
		d, _ := service(t)
		changed := false
		d.Watch(func() { changed = true })
		q, err := d.Do(ctx, a)
		if err != nil || q == nil || changed {
			t.Fatalf("%s: question %v, error %v, changed %v", a.Do, q, err, changed)
		}
		if err := d.Confirm(ctx, q.ID); err != nil || !changed {
			t.Errorf("%s: confirmed: %v, changed %v", a.Do, err, changed)
		}
		if err := d.Confirm(ctx, q.ID); !errors.Is(err, ErrExpired) {
			t.Errorf("%s: a yes counted twice: %v", a.Do, err)
		}
	}
}

// The sessions are in the new language though nothing else was read since.
func TestSpeak(t *testing.T) {
	d, _ := service(t)
	d.Speak("es")
	h, err := d.Sessions(context.Background(), "", true)
	if err != nil || !slices.ContainsFunc(h.Items, func(x desk.Thread) bool { return x.Name == cast["es"]["s1"] }) {
		t.Fatal(h.Items, err)
	}
}

func TestYesExpires(t *testing.T) {
	d, now := service(t)
	q, _ := d.Do(context.Background(), desk.Action{Do: desk.CoverAll})
	*now = now.Add(121 * time.Second)
	if err := d.Confirm(context.Background(), q.ID); !errors.Is(err, ErrExpired) {
		t.Fatal(err)
	}
}

func TestPauseAndResumeAskNothing(t *testing.T) {
	d, _ := service(t)
	for _, a := range []desk.Action{{Do: desk.Pause}, {Do: desk.Resume}, {Do: desk.Hold, ID: "c1"}, {Do: desk.Cover, ID: "c1"}} {
		if q, err := d.Do(context.Background(), a); q != nil || err != nil {
			t.Errorf("%s: %v %v", a.Do, q, err)
		}
	}
}
