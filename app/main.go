// Shikigami is the on-call service's app: a window, and an icon in the menu
// bar. It draws its own interface with mygo, without a web page.
//
//	go run .                       # the on-call service of this Mac, to look at
//	go run . -demo                 # made-up data
//	go run . -demo -scene offline  # another state of it
package main

import (
	"context"
	"errors"
	"flag"
	"image"
	"io"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/i18n"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/desk/link"
	"github.com/leeguooooo/shikigami/app/internal/owner"
	"github.com/leeguooooo/shikigami/app/internal/screen"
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

// For a test build: panelSoon opens the panel of the menu bar, islandSoon shows
// the island, and islandOn is the display that counts as the one in use, counted from 1, or
// below 0 has no display a notch.
var (
	panelSoon  func(*app)
	islandSoon bool
	islandOn   int
)

type app struct {
	t     *words.Text
	m     *view.Model
	demo  *demo.Service // nil when the service is real
	link  *link.Client
	host  *pair.Host // for phones; nil with made-up data
	win   *mygo.Window
	tray  *mygo.Tray
	panel *mygo.Window
	// focused: the window is in front.
	focused bool
	isles   []*isle // none in a test build
	shown   view.Glance
	ui      *ui.Context // of the window
	fresh   *updates    // nil when this build cannot update itself
	// renewed is how the window was before an update, else "".
	renewed string
}

func main() {
	if len(os.Args) == 2 && os.Args[1] == onCallFlag {
		os.Exit(runOnCall())
	}
	made := flag.Bool("demo", false, "show made-up data")
	scene := flag.String("scene", string(demo.Normal), "with -demo: normal, paused, trial, offline, failed, loading or empty")
	page := flag.String("page", "", "home, daily, chats, sessions, mail, people or settings")
	renewed := flag.String("renewed", "", "after an update: open, closed or front, for the window")
	theme := flag.String("theme", "", "light or dark; the system's when empty")
	flag.Parse()

	if runtime.GOOS == "windows" {
		words.Windows()
	}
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
		if !quietly {
			a.link.Log = &link.Log{Path: link.LogPath()}
		}
		svc = a.link
	}
	a.m = view.NewModel(svc, t, mygo.RunOnMain)
	if a.link != nil && a.link.Log != nil {
		a.m.Wrong = a.link.Log.App
	}
	if *made {
		a.m.Checkup = a.demo.Checkup
	} else {
		a.m.Checkup = a.link.Checkup
	}
	a.m.AppIcon = func(app string) image.Image { return screen.Icon(app, 64) }
	if !*made && !quietly {
		name, _ := os.Hostname()
		a.host = pair.NewHost(strings.TrimSuffix(name, ".local"), keep.Secret("phones"), link.Open)
		a.host.Changed = func() {
			a.m.Linked()
			go a.link.Tell()
		}
		if dir, err := os.UserConfigDir(); err == nil {
			a.host.Did = (&record{path: filepath.Join(dir, "Shikigami", "other-macs.jsonl")}).add
		}
		a.host.Picture = a.link.Picture
		a.link.Pairing = a.pairing()
		if owner.Can { // else nobody can prove who they are, and nothing is offered
			a.link.Passes = &keep.Passes{Store: keep.Secret("agreed"), Now: time.Now}
			a.link.Prove = func(project, work string) error {
				return prove(words.For(mygo.App.Locale()).Same.Prove(project, work))
			}
			a.link.Grants = &keep.Grants{Store: keep.Secret("sites"), Now: time.Now}
			a.link.ProveSite = func(at desk.LoginAsk, choice string) error {
				return prove(words.For(mygo.App.Locale()).SignIn.Prove(at.Host, at.Project, choice))
			}
			a.host.ProveSeal = func(name string) error {
				return prove(words.For(mygo.App.Locale()).Seal.Prove(name))
			}
			a.host.Asked, a.host.Took = a.link.Asked, a.link.Took
			a.host.Give = func(x desk.Ask, choice string, by pair.Phone) error {
				ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
				defer cancel()
				return a.link.Agreed(ctx, x, choice, time.Now(), by.Name, by.Key)
			}
			a.host.Renew = func(app desk.App, step string) (desk.Joined, error) {
				ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
				defer cancel()
				return a.link.SignBack(ctx, app, step)
			}
			a.host.Prove = func(name string) error {
				return prove(words.For(mygo.App.Locale()).Macs.Prove(name))
			}
		}
		a.notices()
		if runtime.GOOS == "darwin" {
			a.permits()
		}
		a.m.Phones = a.host
		if runtime.GOOS == "darwin" {
			macs := pair.NewMacs(keep.Secret("macs"), a.host)
			macs.Changed = a.m.MacsChanged
			a.m.Macs, a.m.Reach = macs, func(id string) (desk.Service, func()) { return reach(macs, id) }
		}
		a.m.Counter = link.Stats
		a.m.Reporter = link.Problems
		go a.count()
	}
	a.m.Demo = *made
	a.m.NoIsland = runtime.GOOS != "darwin"
	a.m.AppVersion = mygo.App.Version()
	a.m.Picture = func() ([]byte, error) { return a.win.CapturePage() }
	// Not a build of one's own, nor one that cannot be written to.
	updating := !*made && !quietly && mygo.Updater.Enabled()
	if *page != "" {
		a.m.Visit(*page)
	}
	switch *theme {
	case "light":
		a.m.Appearance.Set(1)
	case "dark":
		a.m.Appearance.Set(2)
	}
	a.m.Language.Set(mygo.App.ChosenLocale())
	a.m.Choose = func(tag string) {
		mygo.App.SetLocale(tag)
		if a.win != nil {
			a.menu() // the choice shows there also when the words stay the same
		}
	}
	mygo.App.OnLocaleChanged(func(string) { a.speak() })
	mygo.App.SetName(t.AppName)
	if dir, err := os.UserConfigDir(); err == nil {
		// Not named after the app, whose name follows the language.
		dir = filepath.Join(dir, "Shikigami")
		mygo.App.SetPath(mygo.PathUserData, dir)
		first, err := keepIn(dir)
		if *made || quietly || err != nil {
			a.placed("")
		} else {
			a.placed(dir)
			a.bonds(dir)
			a.memory(dir)
		}
		if err != nil {
			log.Println("settings:", err)
		} else if updating {
			byVersion()
			a.keepCurrent(dir, first)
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

// count keeps how the anonymous count stands: shikigami may be installed or
// updated later, and its command can turn the count off too.
func (a *app) count() {
	// A new Mac gets the command in the app's first minutes, and is asked then.
	for _, err := link.Installed(); err != nil; _, err = link.Installed() {
		time.Sleep(5 * time.Second)
	}
	for {
		a.m.ReadStats()
		a.m.ReadProblems()
		time.Sleep(10 * time.Minute)
	}
}

func (a *app) ready() {
	a.win = mygo.NewWindow(mygo.WindowOptions{
		Title: a.t.AppName, Width: size[0], Height: size[1], MinWidth: 860, MinHeight: 560,
		StateKey: stateKey, Hidden: quietly || a.renewed == backOpen || a.renewed == backClosed,
		TitleBarStyle: mygo.TitleBarHiddenInset, TitleBarHeight: 52,
		Vibrancy: mygo.VibrancySidebar,
		Content:  ui.View(a.main),
	})
	if quietly && !islandSoon {
		a.win.SetActiveAppearance(true)
		a.win.ShowInactive()
	}
	if a.renewed == backOpen {
		a.win.ShowInactive()
		a.win.Blur() // behind what is in front now
	}
	if a.fresh != nil {
		a.win.OnFocus(a.fresh.soon)
	}
	// Back from the system's settings.
	a.win.OnFocus(func() {
		if a.m.Permits.Peek() != nil {
			a.m.LookPermits()
		}
	})
	sees := func(on bool) func() { return func() { a.focused = on; a.inFront(); a.m.Front(on) } }
	a.win.OnFocus(sees(true))
	a.win.OnBlur(sees(false))
	a.win.OnHide(sees(false))
	sees(a.win.IsFocused())()
	a.win.OnClose(func(e *mygo.CloseEvent) {
		if !e.Quitting {
			e.PreventDefault()
			a.m.CloseCount()
			a.win.Hide()
		}
	})
	a.shown = ui.Untrack(a.m.Glance)
	a.menu()
	if err := a.icon(); err != nil {
		log.Println("tray:", err)
	}
	if !quietly || islandSoon {
		a.islands()
	}
	if a.link != nil {
		a.link.Start()
	}
	closeCalendar := func() {}
	if a.link != nil && !quietly {
		closeCalendar = a.calendar()
		if runtime.GOOS == "darwin" {
			a.diary()
		}
	}
	if a.host != nil {
		go a.phones()
		a.m.Linked()
	}
	if a.m.Macs != nil {
		go a.m.MacsChanged()
	}
	a.m.Start()
	if a.renewed == backClosed {
		mygo.App.Hide() // whatever was in front stays there
	}
	mygo.Updater.ConfirmStart() // also when its window stays closed
	if panelSoon != nil {
		panelSoon(a)
	}
	mygo.App.OnWillQuit(func(*mygo.QuitEvent) {
		closeCalendar()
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
				p.Asking = &link.Asking{Key: q.Key, Name: q.Name, Code: q.Code, Mac: q.Mac}
			}
			return p
		},
		Open: func() error {
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			return a.host.OpenLink(ctx)
		},
		Lost: func() {
			go func() { // the keychain may be locked
				for err := a.host.Unseal(""); err != nil; err = a.host.Unseal("") {
					log.Println("phones:", err)
					time.Sleep(time.Minute)
				}
			}()
		},
		Answer: func(key string, yes bool) {
			if err := a.host.Answer(key, yes); err != nil {
				log.Println("phones:", err)
			}
		},
	}
}

// reach is the service of another Mac, with what went wrong as the view knows it.
func reach(macs *pair.Macs, id string) (desk.Service, func()) {
	c := link.New()
	c.Dial = func(ctx context.Context) (io.ReadWriteCloser, error) {
		conn, err := macs.Dial(ctx, id)
		switch {
		case errors.Is(err, pair.ErrUnpaired):
			return nil, desk.Unpaired
		case errors.Is(err, pair.ErrVersion):
			return nil, desk.AppOld
		}
		return conn, err
	}
	c.Speak(i18n.Base(words.For(mygo.App.Locale()).Locale))
	c.Start()
	return c, c.Close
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
	a.ui = c
	a.m.Main()
	// The window outlives every other view, so what follows the state for
	// the whole app is here.
	ui.Watch(a.m.Glance, func(g, _ view.Glance) { a.show(g); a.menu() })
	ui.Watch(a.m.Appearance.Get, func(v, _ int) {
		mygo.Theme.SetSource([]mygo.ThemeSource{mygo.ThemeSystem, mygo.ThemeLight, mygo.ThemeDark}[v])
		a.menu() // the choice is marked there
	})
	var tick func()
	tick = func() {
		a.m.Tick()
		if a.fresh != nil {
			a.fresh.follow()
		}
		c.After(10*time.Second, tick)
	}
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
	if a.demo != nil {
		a.demo.Speak(t.Locale)
	} else {
		a.link.Speak(i18n.Base(t.Locale))
	}
	a.m.Speak(t)
	if a.win != nil {
		a.win.SetTitle(t.AppName)
		a.show(ui.Untrack(a.m.Glance))
		a.menu() // also where the state sounds the same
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

func (a *app) scenes() (scenes []*mygo.MenuItem) {
	for _, x := range demo.Scenes {
		scenes = append(scenes, &mygo.MenuItem{Label: a.t.Scenes[string(x)], Type: mygo.MenuItemRadio, Checked: x == a.demo.Scene(), Click: func(*mygo.MenuItem, *mygo.Window) { a.demo.Show(x); a.m.Reload(); a.menu() }})
	}
	return scenes
}

// prove takes Touch ID or the password of this Mac, as a program that may
// control it can click on everything in our window.
func prove(what string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	return owner.Prove(ctx, what)
}
