package main

import (
	"context"
	"log"
	"time"

	"github.com/egoist/mygo"

	"github.com/leeguooooo/shikigami/app/internal/book"
	"github.com/leeguooooo/shikigami/app/internal/planner"
	"github.com/leeguooooo/shikigami/app/words"
)

// Where the user can change their mind about it.
const calendarSettings = "x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars"

// calendar has Calendar and Reminders follow the dates that were found, and
// returns what ends it.
func (a *app) calendar() (stop func()) {
	p, err := planner.NewPlanner()
	if err != nil {
		log.Println("calendar:", err)
		return func() {}
	}
	ctx, cancel := context.WithCancel(context.Background())
	news := make(chan struct{}, 1)
	tell := func() {
		select {
		case news <- struct{}{}:
		default:
		}
	}
	b := &book.Book{Service: a.link, Planner: p,
		Names: func() (list string, day func(time.Time) string) {
			t := words.For(mygo.App.Locale()).Dates
			return t.List, t.Day
		},
		Changed: func(x planner.Access) { mygo.RunOnMain(func() { a.m.Calendar.Set(string(x)) }) }}
	a.m.AskCalendar = func() {
		if a.m.Calendar.Peek() == string(planner.Denied) {
			if err := mygo.Shell.OpenExternal(calendarSettings); err != nil {
				log.Println("calendar:", err)
			}
			return
		}
		go func() {
			b.Ask(ctx)
			tell()
		}()
	}
	a.m.ReadShared = func(done func()) {
		go func() {
			b.Share(ctx, true)
			mygo.RunOnMain(done)
		}()
	}
	unwatch := a.link.Watch(tell)
	go b.Run(ctx, news)
	return func() { unwatch(); cancel() }
}
