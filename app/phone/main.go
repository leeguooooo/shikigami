// The phone's side of Shikigami: the switches of on-call on the Mac that it is
// paired with. It keeps nothing but the key to that Mac.
//
//	go tool mygo dev -platform ios ./phone
package main

import (
	"context"
	"errors"
	"io"
	"log"
	"os"
	"runtime"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/i18n"
	"github.com/egoist/mygo/plugins/camera"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/desk/link"
	"github.com/leeguooooo/shikigami/app/keep"
	_ "github.com/leeguooooo/shikigami/app/locales"
	"github.com/leeguooooo/shikigami/app/pair"
	"github.com/leeguooooo/shikigami/app/view"
	"github.com/leeguooooo/shikigami/app/words"
)

// scan shows what the camera sees, and tells of every code in it. A test build
// replaces it.
var scan = func(win *mygo.Window, found func(string)) (show, stop func(), err error) {
	cam, err := camera.New(win, camera.Options{OnCode: func(c camera.Code) { found(c.Text) }})
	if err != nil {
		return nil, nil, err
	}
	return func() { ui.WebView(cam).Style(s.Width(s.Fill), s.Height(s.Fill)) }, cam.Destroy, nil
}

func main() {
	view.ForPhone()
	mygo.App.SetLanguages(words.Tags...)
	t := words.For(mygo.App.Locale())
	mygo.App.SetName(t.AppName)

	mac := pair.NewMac(keep.Secret("mac"))
	client := link.New()
	client.Dial = func(ctx context.Context) (io.ReadWriteCloser, error) {
		c, err := mac.Dial(ctx)
		switch {
		case errors.Is(err, pair.ErrUnpaired):
			return nil, desk.Unpaired
		case errors.Is(err, pair.ErrVersion):
			return nil, desk.AppOld
		}
		return c, err
	}
	client.Speak(i18n.Base(t.Locale))
	var svc desk.Service = client
	made := os.Getenv("SHIKIGAMI_DEMO") // a scene, for pictures in the simulator
	if made != "" {
		svc = demo.New(demo.Scene(made), t.Locale)
	}
	m := view.NewModel(svc, t, mygo.RunOnMain)
	m.Demo = made != ""
	m.AppVersion = mygo.App.Version()
	m.Language.Set(mygo.App.ChosenLocale())
	m.Choose = mygo.App.SetLocale
	mygo.App.OnLocaleChanged(func(string) {
		t := words.For(mygo.App.Locale())
		client.Speak(i18n.Base(t.Locale))
		m.Speak(t)
	})
	// A link from a mail, a chat or the camera. It may also be what starts the app.
	mygo.App.OnOpenURL(m.Invite)
	mygo.App.WhenReady(func() {
		var win *mygo.Window
		remote := view.Remote{
			Pair: func(ctx context.Context, link string, code func(string)) error {
				return mac.Pair(ctx, link, device(), code)
			},
			Forget:  mac.Forget,
			Changed: func() { client.Wake(); m.Reload() },
			Mac:     func() string { name, _ := mac.Name(); return name },
			Scan:    func(found func(string)) (show, stop func(), err error) { return scan(win, found) },
		}
		win = mygo.NewWindow(mygo.WindowOptions{Title: t.AppName, Width: 390, Height: 844, Content: ui.View(func() {
			m.Phone(remote)
			ui.Watch(m.Appearance.Get, func(v, _ int) {
				mygo.Theme.SetSource([]mygo.ThemeSource{mygo.ThemeSystem, mygo.ThemeLight, mygo.ThemeDark}[v])
			})
		})})
		if made == "" {
			client.Start()
		}
		m.Start()
	})
	mygo.Power.OnResume(func() {
		m.Tick()
		mac.Wake()
		client.Wake()
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}

// device is what the Mac calls this phone. The system no longer tells apps the
// name that its owner gave it.
func device() string {
	if runtime.GOOS == "android" {
		return "Android"
	}
	return "iPhone"
}
