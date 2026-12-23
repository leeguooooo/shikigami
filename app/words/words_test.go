package words

import (
	"fmt"
	"reflect"
	"strings"
	"testing"
	"time"
	"unicode"

	"github.com/egoist/mygo/i18n"
	"golang.org/x/text/encoding/japanese"

	"github.com/leeguooooo/shikigami/app/desk"
)

// said is everything a language says, by where it is said. Functions are called
// with one of something and with several.
func said(t *Text) map[string]string {
	all := map[string]string{}
	var walk func(at string, v reflect.Value)
	walk = func(at string, v reflect.Value) {
		switch v.Kind() {
		case reflect.String:
			all[at] = v.String()
		case reflect.Struct:
			for i := range v.NumField() {
				walk(at+"."+v.Type().Field(i).Name, v.Field(i))
			}
		case reflect.Map:
			for _, k := range v.MapKeys() {
				walk(fmt.Sprintf("%s[%v]", at, k), v.MapIndex(k))
			}
		case reflect.Slice, reflect.Array:
			for i := range v.Len() {
				walk(fmt.Sprintf("%s[%d]", at, i), v.Index(i))
			}
		case reflect.Func:
			if v.IsNil() {
				all[at] = ""
				return
			}
			for n, args := range samples(v.Type()) {
				walk(fmt.Sprintf("%s(%d)", at, n), v.Call(args)[0])
			}
		}
	}
	walk("", reflect.ValueOf(*t))
	return all
}

func samples(f reflect.Type) (calls [][]reflect.Value) {
	calls = [][]reflect.Value{nil}
	for i := range f.NumIn() {
		var values []any
		switch f.In(i) {
		case reflect.TypeFor[string]():
			values = []any{"X", "working", "unknown"}
		case reflect.TypeFor[int]():
			values = []any{1, 2}
		case reflect.TypeFor[desk.App]():
			values = []any{desk.Lark, desk.WeChat}
		case reflect.TypeFor[desk.Scope]():
			values = []any{desk.Person, desk.Group}
		case reflect.TypeFor[time.Time]():
			values = []any{time.Date(2026, 9, 8, 15, 4, 0, 0, time.UTC)}
		case reflect.TypeFor[time.Duration]():
			values = []any{time.Second, 40 * time.Second, time.Minute, time.Hour, 5 * time.Hour, 24 * time.Hour, 72 * time.Hour}
		default:
			panic("no sample of " + f.In(i).String())
		}
		var next [][]reflect.Value
		for _, c := range calls {
			for _, v := range values {
				next = append(next, append(c[:len(c):len(c)], reflect.ValueOf(v)))
			}
		}
		calls = next
	}
	return calls
}

// same are words that Japanese writes as Chinese does.
var same = map[string]bool{"式神": true, "人": true, "秒前": true}

// TestComplete finds what a language does not say, and what it says in Chinese.
func TestComplete(t *testing.T) {
	chinese := said(&zh)
	for _, tag := range Tags {
		text := For(tag)
		if text.Locale != tag || Names[tag] == "" {
			t.Errorf("%s: names itself %q, %q", tag, text.Locale, Names[tag])
		}
		all := said(text)
		for at, was := range chinese {
			s, ok := all[at]
			switch {
			case !ok:
				t.Errorf("%s: %s is missing", tag, at)
			case s == "" && at != ".Space" && was != "":
				t.Errorf("%s: %s is empty", tag, at)
			case strings.Contains(s, "%!"):
				t.Errorf("%s: %s: %s", tag, at, s)
			case tag != "zh-Hans" && Chinese(tag, s):
				t.Errorf("%s: %s is Chinese: %s", tag, at, s)
			case tag == "ja" && s == was && strings.ContainsFunc(s, func(r rune) bool { return unicode.Is(unicode.Han, r) }) && !same[strings.TrimLeft(s, "0123456789 ")]:
				t.Errorf("ja: %s is as in Chinese: %s", at, s)
			}
		}
		if len(all) != len(chinese) {
			t.Errorf("%s says %d things, Chinese %d", tag, len(all), len(chinese))
		}
	}
	if For("fr") != &en || For("zh-Hant") != &en || For("") != &en {
		t.Error("another language is not in English")
	}
}

// Chinese tells whether something is written with Chinese characters that the
// language does not have.
func Chinese(tag, s string) bool {
	for _, r := range s {
		if !unicode.Is(unicode.Han, r) {
			continue
		}
		if tag != "ja" {
			return true
		}
		if _, err := japanese.ShiftJIS.NewEncoder().String(string(r)); err != nil {
			return true
		}
	}
	return false
}

// A Mac in a language the app does not have reads English, which mygo takes
// when nothing suits.
func TestSystemLanguage(t *testing.T) {
	for system, want := range map[string]string{"zh-Hans-JP": "zh-Hans", "ja-JP": "ja", "es-MX": "es", "en-GB": "en", "fr-FR": "", "ko-KR": "", "zh-Hant-TW": ""} {
		if got := i18n.Match([]string{system}, Tags); got != want {
			t.Errorf("%s: %q, not %q", system, got, want)
		}
	}
	if Tags[0] != "en" {
		t.Error("the first language is what everybody else reads")
	}
}

func TestPlural(t *testing.T) {
	for got, want := range map[string]string{
		en.LookingAfter(1): "Covering 1 chat", en.LookingAfter(2): "Covering 2 chats",
		en.Tray("On call", 1): "Shikigami: On call, 1 request waits for you",
		es.LookingAfter(1):    "Cubriendo 1 chat", es.Ago(24 * time.Hour): "hace 1 día", es.Ago(48 * time.Hour): "hace 2 días",
		en.Ago(time.Hour): "1 hour ago", ja.Ago(6 * time.Minute): "6 分前", zh.Ago(6 * time.Minute): "6 分钟前",
	} {
		if got != want {
			t.Errorf("%q, not %q", got, want)
		}
	}
	at := time.Date(2026, 9, 8, 15, 4, 0, 0, time.Local)
	for _, tag := range Tags {
		t.Log(For(tag).Since(at))
	}
}
