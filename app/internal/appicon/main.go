// Appicon draws the app's icon: go run ./internal/appicon resources/icon.png
package main

import (
	"image/color"
	"image/png"
	"log"
	"math"
	"os"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/icons"
)

const size, tile, corner = 1024, 824, 186

func main() {
	// The figure in white, then the tile painted behind it: macOS wants the
	// margin around the tile.
	img := ui.Render(func() {
		ui.Current().Root().Style(s.Background(s.Transparent), s.Align(s.Center), s.Justify(s.Center))
		ui.Icon(icons.Figure).Style(s.Width(560), s.Height(560), s.TextColor(s.RGB(255, 255, 255)))
	}, size, size, 1)
	for y := range size {
		for x := range size {
			cover := inside(float64(x)+0.5-size/2, float64(y)+0.5-size/2)
			t := float64(y-(size-tile)/2) / tile
			back := [3]float64{92 - 50*t, 126 - 50*t, 245 - 50*t}
			at := img.RGBAAt(x, y)
			ink := float64(at.A) / 255
			mix := func(v float64) uint8 { return uint8(math.Round((255*ink + v*(1-ink)) * cover)) }
			img.SetRGBA(x, y, color.RGBA{mix(back[0]), mix(back[1]), mix(back[2]), uint8(math.Round(255 * cover))})
		}
	}
	f, err := os.Create(os.Args[1])
	if err != nil {
		log.Fatal(err)
	}
	if err := png.Encode(f, img); err != nil {
		log.Fatal(err)
	}
	if err := f.Close(); err != nil {
		log.Fatal(err)
	}
}

// inside is how much of the pixel at x, y from the middle the tile covers.
func inside(x, y float64) float64 {
	dx, dy := math.Abs(x)-(tile/2-corner), math.Abs(y)-(tile/2-corner)
	d := math.Hypot(max(dx, 0), max(dy, 0)) + min(max(dx, dy), 0) - corner
	return min(1, max(0, 0.5-d))
}
