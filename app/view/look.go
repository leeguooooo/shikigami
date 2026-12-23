package view

import (
	"os"
	"strconv"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

// The scale of the app: every text is one of these sizes, and every space a
// multiple of 4.
var (
	display = s.Of(s.FontSize(20), s.FontWeight(s.Semibold), s.LineHeight(1.35))
	heading = s.Of(s.FontSize(15), s.FontWeight(s.Semibold), s.LineHeight(1.4))
	strong  = s.Of(s.FontSize(13), s.FontWeight(s.Medium), s.LineHeight(1.5))
	normal  = s.Of(s.FontSize(13), s.LineHeight(1.6))
	small   = s.Of(s.FontSize(12), s.LineHeight(1.5), s.TextColor(s.Palette.TextMuted))
	digits  = s.FontFeatures("tnum")
	oneLine = s.SingleLine(true)
)

// onPhone: the pages are made for a narrow window and for fingers.
var onPhone bool

// ForPhone is called before anything is drawn.
func ForPhone() {
	onPhone = true
	display = s.Of(s.FontSize(22), s.FontWeight(s.Semibold), s.LineHeight(1.35))
	heading = s.Of(s.FontSize(18), s.FontWeight(s.Semibold), s.LineHeight(1.4))
	strong = s.Of(s.FontSize(16), s.FontWeight(s.Medium), s.LineHeight(1.4))
	normal = s.Of(s.FontSize(15), s.LineHeight(1.5))
	small = s.Of(s.FontSize(13), s.LineHeight(1.5), s.TextColor(s.Palette.TextMuted))
}

var (
	pageColor = s.LightDark(s.Hex("#f5f6f8"), s.Hex("#17181b"))
	cardColor = s.LightDark(s.Hex("#ffffff"), s.Hex("#212327"))
	hairline  = s.LightDark(s.RGBA(15, 23, 42, 0.08), s.RGBA(255, 255, 255, 0.08))
	quiet     = s.LightDark(s.RGBA(15, 23, 42, 0.045), s.RGBA(255, 255, 255, 0.06))
	quietOver = s.LightDark(s.RGBA(15, 23, 42, 0.08), s.RGBA(255, 255, 255, 0.10))
	chosenRow = s.LightDark(s.RGBA(49, 87, 213, 0.10), s.RGBA(110, 141, 255, 0.18))

	accent = s.LightDark(s.Hex("#3157d5"), s.Hex("#8ea6ff"))
	green  = s.LightDark(s.Hex("#157f4c"), s.Hex("#4cc38a"))
	amber  = s.LightDark(s.Hex("#a65b00"), s.Hex("#f0a83c"))
	red    = s.LightDark(s.Hex("#c93a34"), s.Hex("#ff7a72"))
	gray   = s.LightDark(s.Hex("#667085"), s.Hex("#9aa1ad"))

	accentTint = s.LightDark(s.RGBA(49, 87, 213, 0.10), s.RGBA(142, 166, 255, 0.16))
	greenTint  = s.LightDark(s.RGBA(21, 127, 76, 0.10), s.RGBA(76, 195, 138, 0.16))
	amberTint  = s.LightDark(s.RGBA(196, 112, 0, 0.12), s.RGBA(240, 168, 60, 0.16))
	redTint    = s.LightDark(s.RGBA(201, 58, 52, 0.10), s.RGBA(255, 122, 114, 0.16))
	grayTint   = quiet

	// Over the window's material, which shows what is behind the window.
	sideColor = s.LightDark(s.RGBA(243, 244, 247, 0.62), s.RGBA(28, 29, 33, 0.72))
)

// tone is a color with a meaning, never the only sign of it.
type tone struct{ ink, tint s.Color }

var (
	toneAccent = tone{accent, accentTint}
	toneGood   = tone{green, greenTint}
	toneWait   = tone{amber, amberTint}
	toneBad    = tone{red, redTint}
	toneQuiet  = tone{gray, grayTint}
)

func themes() (light, dark *ui.Theme) {
	light, dark = ui.LightTheme(), ui.DarkTheme()
	light.Background, light.Surface = s.Hex("#ffffff"), s.Hex("#f2f3f5")
	light.SurfaceHover, light.SurfacePressed = s.Hex("#e8eaee"), s.Hex("#dee1e6")
	light.Border = s.Hex("#dfe2e7")
	light.Text, light.TextMuted = s.Hex("#1c1f26"), s.Hex("#667085")
	light.Accent, light.AccentHover, light.AccentPressed = s.Hex("#3157d5"), s.Hex("#2849ba"), s.Hex("#213d9e")
	light.Danger, light.Success, light.Warning = s.Hex("#c93a34"), s.Hex("#157f4c"), s.Hex("#a65b00")

	dark.Background, dark.Surface = s.Hex("#212327"), s.Hex("#2d3036")
	dark.SurfaceHover, dark.SurfacePressed = s.Hex("#373b42"), s.Hex("#42474f")
	dark.Border = s.Hex("#3a3e45")
	dark.Text, dark.TextMuted = s.Hex("#eceef2"), s.Hex("#9aa1ad")
	dark.Accent, dark.AccentHover, dark.AccentPressed = s.Hex("#4c6fe8"), s.Hex("#5f80f2"), s.Hex("#3f60d3")
	dark.Danger, dark.Success, dark.Warning = s.Hex("#ff7a72"), s.Hex("#4cc38a"), s.Hex("#f0a83c")
	for _, t := range []*ui.Theme{light, dark} {
		t.Radius, t.FontSize = 8, 13
	}
	return light, dark
}

var (
	card = s.Of(s.Background(cardColor), s.Radius(12), s.BorderWidth(1), s.BorderColor(hairline), s.Overflow(s.Clip), s.NoShrink(true),
		s.Shadow(s.BoxShadow{Y: 1, Blur: 2, Color: s.RGBA(15, 23, 42, 0.03)}))
	row   = s.Of(s.Direction(s.Horizontal), s.Align(s.Center), s.Gap(12), s.Padding(12, 16))
	fade  = ui.Animate(&ui.Transition{Opacity: true, Animation: ui.Animation{Duration: 140 * time.Millisecond}})
	ghost = s.Of(s.Background(s.Transparent), s.BorderWidth(0), s.Hover(s.Background(quiet)), s.Pressed(s.Background(quietOver)))
)

type look int

const (
	plain look = iota
	primary
	bare   // no face until hovered
	danger // in red
)

// button is a button of a label after an icon, nil for none.
func button[V ui.StringValue](label V, icon *ui.SVG, k look, do func()) ui.Element {
	var b ui.Element
	if k == primary {
		b = ui.PrimaryButton("")
	} else {
		b = ui.Button("")
	}
	height, side, font := float32(30), float32(12), float32(13)
	if onPhone {
		height, side, font = 38, 16, 15
	}
	b.Style(s.Height(height), s.Padding(0, side), s.Gap(6), s.Radius(8), s.NoShrink(true), s.Align(s.Center), s.Justify(s.Center))
	switch k {
	case bare:
		b.Style(ghost, s.TextColor(s.Palette.TextMuted), s.Hover(s.TextColor(s.Palette.Text)))
	case danger:
		b.Style(s.TextColor(red), s.Hover(s.Background(redTint)))
	}
	b.OnClick(do).Children(func() {
		if icon != nil {
			ui.Icon(icon).Style(s.Width(15), s.Height(15))
		}
		ui.Text(label).Style(s.FontSize(font), s.FontWeight(s.Medium), s.NoWrap(true))
	})
	return b
}

// iconButton names itself in a tooltip.
func iconButton[V ui.StringValue](icon *ui.SVG, label V, do func()) ui.Element {
	return ui.Button("").Label(label).Tooltip(label).
		Style(ghost, s.Width(28), s.Height(28), s.Padding(0), s.Radius(7), s.NoShrink(true), s.Align(s.Center), s.Justify(s.Center),
			s.TextColor(s.Palette.TextMuted), s.Hover(s.TextColor(s.Palette.Text))).
		OnClick(do).Children(func() { ui.Icon(icon).Style(s.Width(16), s.Height(16)) })
}

func pill(text string, t tone) ui.Element {
	e := ui.Row().Style(s.Height(20), s.Padding(0, 8), s.Radius(999), s.Background(t.tint), s.NoShrink(true))
	e.Children(func() {
		ui.Text(text).Style(s.FontSize(11), s.FontWeight(s.Medium), s.TextColor(t.ink), s.NoWrap(true))
	})
	return e
}

// glyph is an icon on a tinted disc.
func glyph(icon *ui.SVG, t tone, size float32) ui.Element {
	e := ui.Box().Style(s.Width(size), s.Height(size), s.Radius(size/2), s.Background(t.tint), s.NoShrink(true), s.Align(s.Center), s.Justify(s.Center))
	e.Children(func() {
		ui.Icon(icon).Style(s.Width(size*0.5), s.Height(size*0.5), s.TextColor(t.ink))
	})
	return e
}

var faces = []tone{
	{s.LightDark(s.Hex("#3d5bb8"), s.Hex("#a9bcff")), s.LightDark(s.Hex("#e5ebfb"), s.Hex("#2c3553"))},
	{s.LightDark(s.Hex("#1c7a68"), s.Hex("#7fd6c2")), s.LightDark(s.Hex("#dcf2ec"), s.Hex("#1f3f3a"))},
	{s.LightDark(s.Hex("#94591a"), s.Hex("#eabf8a")), s.LightDark(s.Hex("#f8ecdc"), s.Hex("#46361f"))},
	{s.LightDark(s.Hex("#9a4468"), s.Hex("#f0aac6")), s.LightDark(s.Hex("#f8e6ed"), s.Hex("#4a2b39"))},
	{s.LightDark(s.Hex("#6a4fa8"), s.Hex("#c9b6f7")), s.LightDark(s.Hex("#eee8fa"), s.Hex("#392f55"))},
	{s.LightDark(s.Hex("#4b6478"), s.Hex("#b0c6d8")), s.LightDark(s.Hex("#e6edf2"), s.Hex("#2c3943"))},
}

// face is a person's or a group's picture: the first letter of the name, on
// the color the name keeps. Groups are squares.
func face(name string, group bool, size float32) ui.Element {
	h, first := 0, "?"
	for i, r := range name {
		if i == 0 {
			first = string(r)
		}
		h = h*31 + int(r)
	}
	t, radius := faces[((h%len(faces))+len(faces))%len(faces)], size/2
	if group {
		radius = size * 0.28
	}
	e := ui.Box().Style(s.Width(size), s.Height(size), s.Radius(radius), s.Background(t.tint), s.NoShrink(true), s.Align(s.Center), s.Justify(s.Center))
	e.Children(func() {
		ui.Text(first).Style(s.FontSize(size*0.42), s.FontWeight(s.Semibold), s.TextColor(t.ink), s.NoWrap(true))
	})
	return e
}

func line() { ui.Box().Style(s.Height(1), s.Background(hairline), s.NoShrink(true)) }

// between is the hairline above a row that is not the first of its list.
func between(first func() bool) {
	ui.Show(func() bool { return !first() }, line)
}

func rule() { ui.Box().Style(s.Width(1), s.Background(hairline), s.NoShrink(true)) }

// caption is the title of a group of rows.
func caption[V ui.StringValue](text V) ui.Element {
	return ui.Text(text).Style(s.FontSize(12), s.FontWeight(s.Semibold), s.TextColor(s.Palette.TextMuted), s.LineHeight(1.5))
}

// section is a title over a card.
func section[V ui.StringValue](title V, fn func()) {
	ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
		ui.Box().Style(s.Padding(0, 4)).Children(func() { caption(title) })
		ui.Column().Style(card).Children(fn)
	})
}

// tilde is a path with the user's directory shortened.
func tilde(dir string) string {
	if home, err := os.UserHomeDir(); err == nil && strings.HasPrefix(dir, home+"/") {
		return "~" + dir[len(home):]
	}
	return dir
}

func itoa(n int) string { return strconv.Itoa(n) }

// setting is a row of a title, what it means, and a control at its end.
func setting[V, W ui.StringValue](title V, about W, control func()) {
	ui.Row().Style(row, s.Gap(16)).Children(func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(title).Style(strong)
			ui.Text(about).Style(small)
		})
		control()
	})
}

// nothing is what shows where there is nothing yet.
func nothing(icon *ui.SVG, title, sub string, action func()) {
	ui.Column().Style(s.Grow(1), s.Align(s.Center), s.Justify(s.Center), s.Gap(6), s.Padding(48, 24)).Children(func() {
		glyph(icon, toneQuiet, 52).Style(s.Margin(0, 0, 8, 0))
		ui.Text(title).Style(heading, s.TextAlign(s.Center))
		if sub != "" {
			ui.Text(sub).Style(small, s.TextAlign(s.Center), s.LineHeight(1.65))
		}
		if action != nil {
			ui.Box().Style(s.Margin(12, 0, 0, 0)).Children(action)
		}
	})
}
