// Package icons holds the app's icons: Lucide's (see lucide/LICENSE), and the
// fox that stands for the app.
package icons

import (
	"embed"
	"strings"

	"github.com/egoist/mygo/ui"
)

//go:embed lucide/*.svg
var files embed.FS

//go:embed fox.png
var fox []byte

func lucide(name string) *ui.SVG {
	b, err := files.ReadFile("lucide/" + name + ".svg")
	if err != nil {
		panic(err)
	}
	// A little lighter than Lucide's 2, to sit beside Chinese text.
	return ui.MustParseSVG([]byte(strings.Replace(string(b), `stroke-width="2"`, `stroke-width="1.75"`, 1)))
}

var (
	House             = lucide("house")
	Smartphone        = lucide("smartphone")
	Pin               = lucide("pin")
	Copy              = lucide("copy")
	MessagesSquare    = lucide("messages-square")
	Users             = lucide("users")
	Settings          = lucide("settings")
	Pause             = lucide("pause")
	Play              = lucide("play")
	Plus              = lucide("plus")
	Search            = lucide("search")
	ExternalLink      = lucide("external-link")
	SquareTerminal    = lucide("square-terminal")
	ShieldCheck       = lucide("shield-check")
	Eye               = lucide("eye")
	Tag               = lucide("tag")
	Check             = lucide("check")
	X                 = lucide("x")
	Ellipsis          = lucide("ellipsis")
	CircleAlert       = lucide("circle-alert")
	TriangleAlert     = lucide("triangle-alert")
	CircleCheck       = lucide("circle-check")
	PencilLine        = lucide("pencil-line")
	Send              = lucide("send")
	Clock             = lucide("clock")
	BookOpen          = lucide("book-open")
	RefreshCw         = lucide("refresh-cw")
	MessageCircle     = lucide("message-circle")
	User              = lucide("user")
	LogOut            = lucide("log-out")
	ChevronRight      = lucide("chevron-right")
	Info              = lucide("info")
	Power             = lucide("power")
	Unplug            = lucide("unplug")
	Inbox             = lucide("inbox")
	CircleSlash       = lucide("circle-slash")
	Hourglass         = lucide("hourglass")
	Hand              = lucide("hand")
	Bell              = lucide("bell")
	Trash2            = lucide("trash-2")
	AtSign            = lucide("at-sign")
	Briefcase         = lucide("briefcase")
	SlidersHorizontal = lucide("sliders-horizontal")
	Sun               = lucide("sun")
	Moon              = lucide("moon")
	Monitor           = lucide("monitor")
	RotateCcw         = lucide("rotate-ccw")
	CirclePause       = lucide("circle-pause")
	Mail              = lucide("mail")
)

// Fox is the project's artwork (docs/assets/shikigami.png), made smaller by
// internal/appicon.
var Fox = func() *ui.Bitmap {
	b, err := ui.DecodeBitmap(fox)
	if err != nil {
		panic(err)
	}
	return b
}()

// Head is the outline of the same fox in one color, for the menu bar.
var Head = ui.MustParseSVG([]byte(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="129 28 915 915" fill="currentColor"><path fill-rule="evenodd" d="M218 45 555 322 604 312 650 324 930 72 1003 440 943 578 1035 726 603 928 138 730 230 578 155 440ZM375 541 530 642 588 735 510 768 368 750 282 650ZM823 541 672 642 615 735 692 768 835 747 918 650ZM258 130 445 415 285 452 262 560 213 435ZM902 150 755 418 890 455 910 560 952 435Z"/></svg>`))
