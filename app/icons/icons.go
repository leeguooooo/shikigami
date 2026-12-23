// Package icons holds the app's icons: Lucide's (see lucide/LICENSE), and the
// paper figure that stands for the app.
package icons

import (
	"embed"
	"strings"

	"github.com/egoist/mygo/ui"
)

//go:embed lucide/*.svg
var files embed.FS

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

// FigureShape is the outline of a hitogata, the paper figure a shikigami is
// called with, in a box of 24 by 24.
const FigureShape = `<path d="M12 1.6a3.4 3.4 0 0 1 1.9 6.2h6.9a1 1 0 0 1 1 1v5.1a.8.8 0 0 1-1 .8l-4.5-1.2 1.6 7.6a1 1 0 0 1-1 1.2H7.1a1 1 0 0 1-1-1.2l1.6-7.6-4.5 1.2a.8.8 0 0 1-1-.8V8.8a1 1 0 0 1 1-1h6.9A3.4 3.4 0 0 1 12 1.6z"/>`

// Figure is the app's mark.
var Figure = ui.MustParseSVG([]byte(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">` + FigureShape + `</svg>`))
