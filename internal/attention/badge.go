package attention

import (
	"image"
	"image/color"
	"strconv"
	"sync"

	"golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
)

var badgeFont = sync.OnceValues(func() (*opentype.Font, error) {
	return opentype.Parse(gobold.TTF)
})

// Centre the visible ink, not the advance or line height. The taskbar can
// display just 16 pixels, so rasterise outlines before one filtered reduction.
func badgeImage(count, pixels int) (*image.RGBA, error) {
	tf, err := badgeFont()
	if err != nil {
		return nil, err
	}
	label := strconv.Itoa(count)
	if count > 99 {
		label = "99+"
	}
	const sample = 6
	size := pixels * sample
	face, err := opentype.NewFace(tf, &opentype.FaceOptions{Size: float64(size), DPI: 72, Hinting: font.HintingNone})
	if err != nil {
		return nil, err
	}
	defer face.Close()
	bounds, _ := font.BoundString(face, label)
	glyphs := image.NewAlpha(image.Rect(0, 0, (bounds.Max.X - bounds.Min.X).Ceil(), (bounds.Max.Y - bounds.Min.Y).Ceil()))
	pen := font.Drawer{Dst: glyphs, Src: image.White, Face: face, Dot: fixed.Point26_6{X: -bounds.Min.X, Y: -bounds.Min.Y}}
	pen.DrawString(label)

	// Round for one digit. Wider shoulders keep the corners of two digits legible.
	plate := image.NewRGBA(image.Rect(0, 0, size, size))
	r := size / 2
	if len(label) > 1 {
		r = size / 3
	}
	for y := range size {
		for x := range size {
			dx, dy := max(r-x, 0, x-size+1+r), max(r-y, 0, y-size+1+r)
			if dx*dx+dy*dy <= r*r {
				plate.SetRGBA(x, y, color.RGBA{A: 255})
			}
		}
	}
	height, width := size*69/100, size*80/100
	if len(label) == 2 {
		height = size * 59 / 100
	}
	if len(label) == 3 {
		height = size * 48 / 100
		width = size * 87 / 100
	}
	width = min(width, height*glyphs.Rect.Dx()/glyphs.Rect.Dy())
	box := image.Rect(0, 0, width, height).Add(image.Pt((size-width)/2, (size-height)/2))
	ink := image.NewAlpha(box)
	draw.CatmullRom.Scale(ink, box, glyphs, glyphs.Bounds(), draw.Src, nil)
	draw.DrawMask(plate, box, image.White, image.Point{}, ink, box.Min, draw.Over)
	img := image.NewRGBA(image.Rect(0, 0, pixels, pixels))
	draw.CatmullRom.Scale(img, img.Bounds(), plate, plate.Bounds(), draw.Src, nil)
	return img, nil
}
