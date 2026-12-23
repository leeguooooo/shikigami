package words

import (
	"reflect"
	"testing"
)

// TestComplete finds what a language does not say.
func TestComplete(t *testing.T) {
	for name, text := range map[string]*Text{"zh": &zh} {
		v := reflect.ValueOf(*text)
		for i := range v.NumField() {
			f, field := v.Field(i), v.Type().Field(i).Name
			if f.IsZero() {
				t.Errorf("%s: %s is missing", name, field)
			}
			if f.Kind() == reflect.Map && f.Type().Elem().Kind() == reflect.String {
				for _, k := range f.MapKeys() {
					if f.MapIndex(k).String() == "" {
						t.Errorf("%s: %s[%v] is empty", name, field, k)
					}
				}
			}
		}
	}
}
