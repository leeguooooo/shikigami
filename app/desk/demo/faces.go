package demo

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"math"
	"strings"

	"github.com/leeguooooo/shikigami/app/desk"
)

// Picture draws somebody who does not exist: the file names the number of the
// drawing. Nobody's photo is in the demo.
func (d *Service) Picture(file string) []byte {
	n := 0
	for _, r := range strings.TrimSuffix(file, ".png") {
		n = n*31 + int(r)
	}
	n &= math.MaxInt // a long name goes round
	pick := func(of []color.RGBA, salt int) color.RGBA { return of[(n/salt)%len(of)] }
	back := pick([]color.RGBA{{186, 212, 232, 255}, {240, 214, 178, 255}, {200, 220, 190, 255}, {226, 198, 214, 255}, {204, 200, 232, 255}, {242, 224, 160, 255}}, 1)
	skin := pick([]color.RGBA{{246, 212, 184, 255}, {226, 178, 142, 255}, {160, 112, 82, 255}, {252, 224, 200, 255}}, 7)
	hair := pick([]color.RGBA{{44, 36, 34, 255}, {96, 62, 40, 255}, {150, 98, 52, 255}, {92, 92, 100, 255}}, 11)
	coat := pick([]color.RGBA{{52, 88, 140, 255}, {168, 72, 64, 255}, {62, 116, 96, 255}, {90, 78, 130, 255}, {212, 150, 60, 255}}, 5)
	long := n%2 == 0
	const size = 160
	img := image.NewRGBA(image.Rect(0, 0, size, size))
	oval := func(x, y, cx, cy, rx, ry float64) bool { return math.Hypot((x-cx)/rx, (y-cy)/ry) < 1 }
	at := func(x, y float64) color.RGBA {
		switch {
		case oval(x, y, .5, .5, .19, .24) && y > .4:
			return skin
		case oval(x, y, .5, .4, .235, .235), long && x > .27 && x < .73 && y > .4 && y < .74:
			return hair
		case x > .43 && x < .57 && y > .6 && y < .8:
			return skin
		case oval(x, y, .5, 1.05, .4, .33):
			return coat
		}
		return back
	}
	for y := range size {
		for x := range size {
			var sum [3]int
			for i := range 4 {
				c := at((float64(x)+.25+.5*float64(i%2))/size, (float64(y)+.25+.5*float64(i/2))/size)
				sum[0], sum[1], sum[2] = sum[0]+int(c.R), sum[1]+int(c.G), sum[2]+int(c.B)
			}
			img.SetRGBA(x, y, color.RGBA{uint8(sum[0] / 4), uint8(sum[1] / 4), uint8(sum[2] / 4), 255})
		}
	}
	var b bytes.Buffer
	_ = png.Encode(&b, img)
	return b.Bytes()
}

// portraits gives some of the made-up people a picture; the others keep the
// first letter of their name, as with an account that shows none.
func portraits(x *desk.Net) {
	x.Faces = map[string]string{"me": "me.png"}
	for i, k := range x.People {
		if i%5 != 1 && i%5 != 3 {
			x.Faces[k.Accounts[0].Key] = k.Accounts[0].Key + ".png"
		}
	}
}
