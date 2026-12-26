// Shikigami is the on-call service's app: a window, and an icon in the menu
// bar. It draws its own interface with mygo, without a web page.
//
//	go run .                       # the on-call service of this Mac, to look at
//	go run . -demo                 # made-up data
//	go run . -demo -scene offline  # another state of it
package main

import (
	"context"
	"flag"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/i18n"
	"github.com/egoist/mygo/plugins/updater"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/desk/link"
	"github.com/leeguooooo/shikigami/app/keep"
	_ "github.com/leeguooooo/shikigami/app/locales" // names the bundle, and says mygo's own texts in Spanish
	"github.com/leeguooooo/shikigami/app/pair"
	"github.com/leeguooooo/shikigami/app/view"
	"github.com/leeguooooo/shikigami/app/words"
)

// The window a test build looks at: shown behind the user's own, and drawn as
// though it were in front. See e2e.go.
var quietly bool

// stateKey remembers where the window was.
var stateKey = "main"

var size = [2]int{1080, 720}

// panelSoon opens the panel of the menu bar in a test build.
var panelSoon func(*app)

type app struct {
	t     *words.Text
	m     *view.Model
	demo  *demo.Service // nil when the service is real
	link  *link.Client
	host  *pair.Host // for phones; nil with made-up data
	win   *mygo.Window
	tray  *mygo.Tray
	panel *mygo.Window
	shown view.Glance
	// updates: this build can update itself.
	updates bool
	// first: no choice about updates was made yet. renewed: how the window was
	// before an update, else "".
	first   bool
	renewed string
}

func main() {
	made := flag.Bool("demo", false, "show made-up data")
	scene := flag.String("scene", string(demo.Normal), "with -demo: normal, paused, trial, offline, failed, loading or empty")
	page := flag.String("page", "", "home, chats, sessions, mail, people or settings")
	renewed := flag.String("renewed", "", "after an update: open or closed, as the window was")
	theme := flag.String("theme", "", "light or dark; the system's when empty")
	flag.Parse()

	mygo.App.SetLanguages(words.Tags...)
	if mygo.App.ChosenLocale() == "zh-CN" {
		mygo.App.SetLocale("") // the prototype set it, not the user
	}
	t := words.For(mygo.App.Locale())
	a := &app{t: t, renewed: *renewed}
	var svc desk.Service
	if *made {
		a.demo = demo.New(demo.Scene(*scene), t.Locale)
		svc = a.demo
	} else {
		a.link = link.New()
		a.link.Speak(i18n.Base(t.Locale))
		svc = a.link
	}
	a.m = view.NewModel(svc, t, mygo.RunOnMain)
	if !*made && !quietly {
		name, _ := os.Hostname()
		a.host = pair.NewHost(strings.TrimSuffix(name, ".local"), keep.Secret("phones"), link.Open)
		a.host.Changed = func() {
			a.m.Linked()
			go a.link.Tell()
		}
		a.link.Pairing = a.pairing()
		a.m.Phones = a.host
	}
	a.m.Demo = *made
	a.m.AppVersion = mygo.App.Version()
	// Not a build of one's own, nor one that cannot be written to.
	if a.updates = !*made && !quietly && mygo.Updater.Enabled(); a.updates {
		mygo.Use(updater.New(updater.Options{ErrorDetail: func(err error) string {
			log.Println("update:", err)
			return ""
		}}))
		a.m.Update = updater.CheckForUpdates
	}
	if *page != "" {
		a.m.Go(*page)
	}
	switch *theme {
	case "light":
		a.m.Appearance.Set(1)
	case "dark":
		a.m.Appearance.Set(2)
	}
	a.m.Language.Set(mygo.App.ChosenLocale())
	a.m.Choose = mygo.App.SetLocale
	mygo.App.OnLocaleChanged(func(string) { a.speak() })
	mygo.App.SetName(t.AppName)
	if dir, err := os.UserConfigDir(); err == nil {
		// Not named after the app, whose name follows the language.
		dir = filepath.Join(dir, "Shikigami")
		mygo.App.SetPath(mygo.PathUserData, dir)
		if a.first, err = keepIn(dir); err != nil {
			log.Println("settings:", err)
		}
	}
	if quietly {
		mygo.App.SetActivationPolicy(mygo.ActivationPolicyAccessory)
	} else if !mygo.App.RequestSingleInstanceLock() {
		return
	}
	mygo.App.OnSecondInstance(func([]string, string) { a.open() })
	// Closed windows leave the icon in the menu bar.
	mygo.App.OnWindowAllClosed(func() {})
	mygo.App.OnActivate(func(visible bool) {
		if !visible {
			a.open()
		}
	})
	mygo.App.WhenReady(a.ready)
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}

func (a *app) ready() {
	a.win = mygo.NewWindow(mygo.WindowOptions{
		Title: a.t.AppName, Width: size[0], Height: size[1], MinWidth: 860, MinHeight: 560,
		StateKey: stateKey, Hidden: quietly || a.renewed != "",
		TitleBarStyle: mygo.TitleBarHiddenInset, TitleBarHeight: 52,
		Vibrancy: mygo.VibrancySidebar,
		Content:  ui.View(a.main),
	})
	if quietly {
		a.win.SetActiveAppearance(true)
		a.win.ShowInactive()
	}
	if a.renewed == "open" {
		a.win.ShowInactive()
	}
	if a.updates {
		a.updating(a.first)
	}
	a.win.OnClose(func(e *mygo.CloseEvent) {
		if !e.Quitting {
			e.PreventDefault()
			a.win.Hide()
		}
	})
	a.menu()
	if err := a.icon(); err != nil {
		log.Println("tray:", err)
	}
	if a.link != nil {
		a.link.Start()
	}
	if a.host != nil {
		go a.phones()
	}
	a.m.Start()
	if a.renewed == "closed" {
		mygo.App.Hide() // whatever was in front stays there
	}
	if panelSoon != nil {
		panelSoon(a)
	}
	mygo.App.OnWillQuit(func(*mygo.QuitEvent) {
		a.m.Stop()
		if a.link != nil {
			a.link.Close()
		}
		if a.host != nil {
			a.host.Close()
		}
		if a.tray != nil {
			a.tray.Destroy()
		}
	})
}

// pairing lets shikigami do what the settings do about a new phone, for a user
// who is not at the Mac.
func (a *app) pairing() *link.Pairing {
	return &link.Pairing{
		Now: func() link.Pair {
			x := a.host.Status()
			p := link.Pair{Link: x.Link, Until: x.Until}
			if q := x.Asking; q != nil {
				p.Asking = &link.Asking{Key: q.Key, Name: q.Name, Code: q.Code}
			}
			return p
		},
		Open: func() error {
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			return a.host.OpenLink(ctx)
		},
		Answer: func(key string, yes bool) {
			if err := a.host.Answer(key, yes); err != nil {
				log.Println("phones:", err)
			}
		},
	}
}

// phones lets the paired ones connect, as soon as there is a network.
func (a *app) phones() {
	for wait := 5 * time.Second; ; wait = min(2*wait, 5*time.Minute) {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		err := a.host.Start(ctx)
		cancel()
		if err == nil {
			return
		}
		log.Println("phones:", err)
		time.Sleep(wait)
	}
}

func (a *app) main() {
	c := ui.Current()
	a.m.Main()
	// The window outlives every other view, so what follows the state for
	// the whole app is here.
	ui.Watch(a.m.Glance, func(g, _ view.Glance) { a.show(g) })
	ui.Watch(a.m.Appearance.Get, func(v, _ int) {
		mygo.Theme.SetSource([]mygo.ThemeSource{mygo.ThemeSystem, mygo.ThemeLight, mygo.ThemeDark}[v])
	})
	var tick func()
	tick = func() { a.m.Tick(); c.After(10*time.Second, tick) }
	c.After(10*time.Second, tick)
}

// speak says everything in the language that the app shows now.
func (a *app) speak() {
	t := words.For(mygo.App.Locale())
	if t == a.t {
		return
	}
	a.t = t
	mygo.App.SetName(t.AppName)
	if a.panel != nil {
		a.panel.Close()
	}
	if a.demo != nil {
		a.demo.Speak(t.Locale)
	} else {
		a.link.Speak(i18n.Base(t.Locale))
	}
	a.m.Speak(t)
	if a.win != nil {
		a.win.SetTitle(t.AppName)
		a.menu()
		a.show(a.shown)
	}
}

func (a *app) open() {
	if a.panel != nil {
		a.panel.Close()
	}
	if a.win != nil {
		a.win.Show()
		a.win.Focus()
	}
}

func (a *app) menu() {
	t := a.t
	click := func(fn func()) func(*mygo.MenuItem, *mygo.Window) { return func(*mygo.MenuItem, *mygo.Window) { fn() } }
	page := func(label, id, key string) *mygo.MenuItem {
		return &mygo.MenuItem{Label: label, Accelerator: key, Click: click(func() { a.m.Go(id); a.open() })}
	}
	own := &mygo.MenuItem{Role: mygo.RoleAppMenu}
	if a.updates {
		own = &mygo.MenuItem{Label: t.AppName, Submenu: []*mygo.MenuItem{
			{Role: mygo.RoleAbout}, updater.MenuItem(), mygo.Separator(),
			{Role: mygo.RoleServices}, mygo.Separator(),
			{Role: mygo.RoleHide}, {Role: mygo.RoleHideOthers}, {Role: mygo.RoleUnhide}, mygo.Separator(),
			{Role: mygo.RoleQuit},
		}}
	}
	menus := []*mygo.MenuItem{
		own,
		{Role: mygo.RoleEditMenu},
		{Label: t.MenuDuty, Submenu: []*mygo.MenuItem{
			{Label: t.PauseAll + " / " + t.ResumeAll, Accelerator: "CmdOrCtrl+Shift+P", Click: click(a.m.Toggle)},
		}},
		{Label: t.MenuView, Submenu: []*mygo.MenuItem{
			page(t.Home, "home", "CmdOrCtrl+1"), page(t.Chats, "chats", "CmdOrCtrl+2"), page(t.Sessions2, "sessions", "CmdOrCtrl+3"), page(t.People, "people", "CmdOrCtrl+4"), page(t.Mail, "mail", "CmdOrCtrl+5"),
			page(t.Settings, "settings", "CmdOrCtrl+,"), mygo.Separator(),
			{Label: t.Search, Accelerator: "CmdOrCtrl+K", Click: click(func() { a.open(); a.m.Find() })},
		}},
	}
	if a.demo != nil {
		menus = append(menus, &mygo.MenuItem{Label: t.MenuScenes, Submenu: a.scenes(click)})
	}
	mygo.App.SetMenu(mygo.NewMenu(append(menus, &mygo.MenuItem{Role: mygo.RoleWindowMenu})))
}

func (a *app) scenes(click func(func()) func(*mygo.MenuItem, *mygo.Window)) (scenes []*mygo.MenuItem) {
	for _, x := range demo.Scenes {
		scenes = append(scenes, &mygo.MenuItem{Label: a.t.Scenes[string(x)], Type: mygo.MenuItemRadio, Checked: x == a.demo.Scene(), Click: click(func() { a.demo.Show(x); a.m.Reload() })})
	}
	return scenes
}
