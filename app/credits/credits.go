// Package credits is what Shikigami is made with: the programs it works with, and
// what of others is built in, with their licences. It needs no network.
package credits

import (
	_ "embed"
	"encoding/json"
	"strings"
	"sync"
)

// Work is a program that Shikigami works with. The same list is read by the
// service, which says what is on the computer (src/platforms/oncall-works.ts).
type Work struct {
	ID, Name, URL string
	// Ours: by the makers of Shikigami.
	Ours bool
	// AI: one of those that read and write; only the chosen one is shown.
	AI   bool
	Line map[string]string
}

// Says is what it does here, in the language with this tag.
func (w Work) Says(tag string) string { return w.Line[strings.TrimSuffix(tag, "-Hans")] }

// Package is what of others is built in.
type Package struct {
	Name, Version, Licence, URL string
	// In is where: app, phone or command.
	In    []string
	Texts []int
}

// Key tells two versions of one package apart.
func (p Package) Key() string { return p.Name + " " + p.Version }

//go:embed works.json
var works []byte

// packages.json is written by scripts/credits.ts.
//
//go:embed packages.json
var packages []byte

type built struct {
	Packages []Package
	Texts    []string
}

func must[T any](b []byte) (v T) {
	if err := json.Unmarshal(b, &v); err != nil {
		panic(err)
	}
	return v
}

// Works is the list, ours first.
var Works = sync.OnceValue(func() []Work { return must[[]Work](works) })

var all = sync.OnceValue(func() built { return must[built](packages) })

// Packages are in the order of their names.
func Packages() []Package { return all().Packages }

// Find is the package with this key.
func Find(key string) (Package, bool) {
	for _, p := range Packages() {
		if p.Key() == key {
			return p, true
		}
	}
	return Package{}, false
}

// Text is every licence text of p, one after the other.
func (p Package) Text() string {
	var out []string
	for _, i := range p.Texts {
		out = append(out, all().Texts[i])
	}
	return strings.Join(out, "\n\n* * *\n\n")
}
