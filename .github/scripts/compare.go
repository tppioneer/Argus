// Build the evidence sheet from the pinned prototype and the current run.
// Show both complete client areas at a common height, without stretching.
package main

import (
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"os"
)

func check(err error) {
	if err != nil {
		panic(err)
	}
}
func read(path string) image.Image {
	f, err := os.Open(path)
	check(err)
	defer f.Close()
	im, err := png.Decode(f)
	check(err)
	return im
}
func main() {
	ref, live := read(os.Args[1]), read(os.Args[2])
	r := ref.Bounds()
	if r.Dx() == 2832 && r.Dy() == 1800 {
		r = image.Rect(76, 64, 2756, 1736)
	}
	h := live.Bounds().Dy()
	w := r.Dx() * h / r.Dy()
	out := image.NewRGBA(image.Rect(0, 0, w+12+live.Bounds().Dx(), h))
	draw.Draw(out, out.Bounds(), image.NewUniform(color.RGBA{202, 209, 220, 255}), image.Point{}, draw.Src)
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			var red, green, blue, n uint32
			for i := y * r.Dy() / h; i < max(y*r.Dy()/h+1, (y+1)*r.Dy()/h); i++ {
				for j := x * r.Dx() / w; j < max(x*r.Dx()/w+1, (x+1)*r.Dx()/w); j++ {
					a, b, c, _ := ref.At(r.Min.X+j, r.Min.Y+i).RGBA()
					red += a
					green += b
					blue += c
					n++
				}
			}
			out.SetRGBA(x, y, color.RGBA{uint8(red / n >> 8), uint8(green / n >> 8), uint8(blue / n >> 8), 255})
		}
	}
	draw.Draw(out, image.Rect(w+12, 0, out.Bounds().Max.X, h), live, image.Point{}, draw.Src)
	f, err := os.Create(os.Args[3])
	check(err)
	check(png.Encode(f, out))
	check(f.Close())
}
