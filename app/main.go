// Shikigami is the on-call service's app: a window, and an icon in the menu
// bar. It draws its own interface with mygo, without a web page.
//
//	go run .                       # the on-call service of this Mac, to look at
//	go run . -demo                 # made-up data
//	go run . -demo -scene offline  # another state of it
package main

import (
	"flag"
	"log"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/desk/link"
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
	win   *mygo.Window
	tray  *mygo.Tray
	panel *mygo.Window
	shown view.Glance
}

func main() {
	made := flag.Bool("demo", false, "show made-up data")
	scene := flag.String("scene", string(demo.Normal), "with -demo: normal, paused, trial, offline, failed, loading or empty")
	page := flag.String("page", "", "home, chats, sessions, people or settings")
	theme := flag.String("theme", "", "light or dark; the system's when empty")
	flag.Parse()

	t := words.For("zh")
	a := &app{t: t}
	var svc desk.Service
	if *made {
		a.demo = demo.New(demo.Scene(*scene))
		svc = a.demo
	} else {
		a.link = link.New()
		svc = a.link
	}
	a.m = view.NewModel(svc, t, mygo.RunOnMain)
	a.m.Demo = *made
	if *page != "" {
		a.m.Go(*page)
	}
	switch *theme {
	case "light":
		a.m.Appearance.Set(1)
	case "dark":
		a.m.Appearance.Set(2)
	}
	mygo.App.SetName(t.AppName)
	mygo.App.SetLocale("zh-CN")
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
		StateKey: stateKey, Hidden: quietly,
		TitleBarStyle: mygo.TitleBarHiddenInset, TitleBarHeight: 52,
		Vibrancy: mygo.VibrancySidebar,
		Content:  ui.View(a.main),
	})
	if quietly {
		a.win.SetActiveAppearance(true)
		a.win.ShowInactive()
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
	a.m.Start()
	if panelSoon != nil {
		panelSoon(a)
	}
	mygo.App.OnWillQuit(func(*mygo.QuitEvent) {
		a.m.Stop()
		if a.link != nil {
			a.link.Close()
		}
		if a.tray != nil {
			a.tray.Destroy()
		}
	})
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
	menus := []*mygo.MenuItem{
		{Role: mygo.RoleAppMenu},
		{Role: mygo.RoleEditMenu},
		{Label: t.MenuDuty, Submenu: []*mygo.MenuItem{
			{Label: t.PauseAll + " / " + t.ResumeAll, Accelerator: "CmdOrCtrl+Shift+P", Click: click(a.m.Toggle)},
		}},
		{Label: t.MenuView, Submenu: []*mygo.MenuItem{
			page(t.Home, "home", "CmdOrCtrl+1"), page(t.Chats, "chats", "CmdOrCtrl+2"), page(t.Sessions2, "sessions", "CmdOrCtrl+3"), page(t.People, "people", "CmdOrCtrl+4"),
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
	names := map[demo.Scene]string{demo.Normal: "平常", demo.Paused: "已暂停", demo.Trial: "试写中", demo.Offline: "飞书掉线", demo.Failed: "连不上服务", demo.Loading: "读取中", demo.Empty: "刚装好"}
	for _, x := range demo.Scenes {
		scenes = append(scenes, &mygo.MenuItem{Label: names[x], Type: mygo.MenuItemRadio, Checked: x == a.demo.Scene(), Click: click(func() { a.demo.Show(x); a.m.Reload() })})
	}
	return scenes
}
