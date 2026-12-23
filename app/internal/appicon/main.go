// Appicon draws the app's icon and the picture in its window from the
// project's own artwork, the fox in the README:
// go run ./internal/appicon ../docs/assets/shikigami.png resources/icon.png icons/fox.png
package main

import (
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"log"
	"math"
	"os"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

const size, tile, corner = 1024, 824, 186

func main() {
	fox := cut(load(os.Args[1]))
	save(os.Args[3], at(fox, 208, 208))
	// The fox, then the tile painted behind it: macOS wants the margin around
	// the tile.
	img := at(fox, size, 640)
	for y := range size {
		for x := range size {
			cover := inside(float64(x)+0.5-size/2, float64(y)+0.5-size/2)
			t := float64(y-(size-tile)/2) / tile
			back := [3]float64{62 - 34*t, 92 - 46*t, 158 - 68*t}
			c := img.RGBAAt(x, y)
			rest := 1 - float64(c.A)/255
			mix := func(ink uint8, v float64) uint8 { return uint8(math.Round((float64(ink) + v*rest) * cover)) }
			img.SetRGBA(x, y, color.RGBA{mix(c.R, back[0]), mix(c.G, back[1]), mix(c.B, back[2]), uint8(math.Round(255 * cover))})
		}
	}
	save(os.Args[2], img)
}

// at is the picture with its longer side as given, in the middle of a square.
func at(img *image.RGBA, square, side int) *image.RGBA {
	b := img.Bounds()
	k := float64(side) / float64(max(b.Dx(), b.Dy()))
	return ui.Render(func() {
		ui.Current().Root().Style(s.Background(s.Transparent), s.Align(s.Center), s.Justify(s.Center))
		ui.Image(ui.NewBitmap(img)).Style(s.Width(float64(b.Dx())*k), s.Height(float64(b.Dy())*k))
	}, square, square, 1)
}

// cut leaves out the specks around the fox, and the empty border.
func cut(img *image.RGBA) *image.RGBA {
	b := img.Bounds()
	seen := map[image.Point]bool{}
	var most []image.Point
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			var part []image.Point
			todo := []image.Point{{X: x, Y: y}}
			for len(todo) > 0 {
				p := todo[len(todo)-1]
				todo = todo[:len(todo)-1]
				if seen[p] || img.RGBAAt(p.X, p.Y).A < 128 {
					continue
				}
				seen[p] = true
				part = append(part, p)
				todo = append(todo, p.Add(image.Pt(1, 0)), p.Add(image.Pt(-1, 0)), p.Add(image.Pt(0, 1)), p.Add(image.Pt(0, -1)))
			}
			if len(part) > len(most) {
				most = part
			}
		}
	}
	var box image.Rectangle
	for _, p := range most {
		box = box.Union(image.Rectangle{Min: p, Max: p.Add(image.Pt(1, 1))})
	}
	out := image.NewRGBA(image.Rect(0, 0, box.Dx(), box.Dy()))
	for _, p := range most {
		out.SetRGBA(p.X-box.Min.X, p.Y-box.Min.Y, img.RGBAAt(p.X, p.Y))
	}
	return out
}

func load(path string) *image.RGBA {
	f, err := os.Open(path)
	if err != nil {
		log.Fatal(err)
	}
	defer f.Close()
	img, err := png.Decode(f)
	if err != nil {
		log.Fatal(err)
	}
	out := image.NewRGBA(img.Bounds())
	draw.Draw(out, out.Bounds(), img, img.Bounds().Min, draw.Src)
	return out
}

func save(path string, img image.Image) {
	f, err := os.Create(path)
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
