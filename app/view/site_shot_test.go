package view

import (
	"context"
	"image"
	"image/draw"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// gathered is the demo with many people, and with the map around one of them.
type gathered struct {
	*demo.Service
	around desk.Around
}

func (c gathered) Around(ctx context.Context, kind, ref string) (desk.Around, error) {
	if ref == c.around.Centre.Ref {
		return c.around, nil
	}
	return c.Service.Around(ctx, kind, ref)
}

func (c gathered) Things(ctx context.Context, id string) (desk.Things, error) {
	if id != c.around.Centre.Ref {
		return c.Service.Things(ctx, id)
	}
	var out desk.Things
	for _, x := range c.around.Near {
		if x.Kind == "matter" {
			out.Matters = append(out.Matters, desk.Thing{ID: x.ID, Title: x.Name, State: x.State, Waits: x.Waits, From: x.Tie.At.Time, To: x.Tie.At.Time})
		}
	}
	out.Total = len(out.Matters)
	return out, nil
}

// gather shows many people, with one card open.
func (b *bench) gather(lang string) {
	net, who := demo.Crowded(lang, time.Now())
	b.m.svc = gathered{b.d, demo.Together(net, lang, time.Now())}
	b.alter(func(s *desk.Snapshot) { s.Net = net })
	b.settle()
	b.click(who)
	b.settleFor(80 * time.Millisecond)
	b.settle()
}

// SITE_SHOTS=dir draws what the website shows, with made-up data: site/shots.sh.
func TestSiteShots(t *testing.T) {
	dir := os.Getenv("SITE_SHOTS")
	if dir == "" {
		t.Skip()
	}
	save := func(b *bench, name string, x, y, w, h float32) {
		b.tt.SetScale(2)
		b.tt.Advance(2 * time.Second)
		img := b.tt.Image()
		r := image.Rect(int(x*2), int(y*2), int((x+w)*2), int((y+h)*2)).Intersect(img.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, r.Dx(), r.Dy()))
		draw.Draw(out, out.Bounds(), img, r.Min, draw.Src)
		shoot(t, filepath.Join(dir, name+".png"), out)
	}
	type said struct{ tag, rows, rowsSaid, names, old, days, who, did, undo, by string }
	// What is asked in a group, by its language: the group, who asks, what, the draft, and a second one about money.
	asked := map[string][6]string{
		"zh": {"水獭笔记用户群", "阿木", "打开大文件就退出", "你用的是哪个版本？", "晚风", "能退款吗？"},
		"en": {"Otter users", "Owen", "It closes when I open a large file", "Which version do you have?", "June", "Can I get my money back?"},
		"ja": {"Otter ユーザー会", "ソラ", "大きいファイルを開くと終了します", "どの版をお使いですか", "ゆうなぎ", "返金してもらえますか？"},
		"es": {"Usuarios de Otter", "Bruno", "Se cierra al abrir un archivo grande", "¿Qué versión tienes?", "Brisa", "¿Me devolvéis el dinero?"},
	}
	// Customers of a made-up shop who write to one person, for the guides: who, and what is under the name.
	type customer struct{ name, says, draft string } // what they say, only where it is shown
	talks := map[string][4]customer{
		"zh": {{"林晚", "", ""}, {"周小满", "", ""}, {"许岚", "想问能不能便宜 200", ""}, {"陈木", "", ""}},
		"en": {{"Nora Ellis", "", ""}, {"Marcus Hale", "", ""}, {"Iris Wood", "asks for 20 off", ""}, {"Tom Reed", "", ""}},
	}
	drafts := map[string][3]customer{
		"zh": {{"林晚", "发票在哪开？", "在订单页点「申请发票」，填好抬头就能开"}, {"周小满", "这单能便宜 200 么？", ""}, {"陈木", "说明书在哪下载？", "在商品页最下面，点「说明书」就能下"}},
	}
	for _, x := range []said{
		{"zh-Hans", "导出接口每页给 50 条还是 100 条", "50 条", "埋点名要不要沿用旧的", "登录页先用旧文案吗", "12月29日 – 1月5日", "顾北辰", "修好测试环境的登录报错", "撤回那次提交", "星图登录"},
		{"en", "50 or 100 rows a page in the export", "50", "Keep the old event names?", "Old text on the sign-in page for now?", "Dec 29 – Jan 5", "Marcus Hale", "Fixed the sign-in error in the test environment", "revert that commit", "Starmap sign-in"},
		{"ja", "エクスポートは 1 ページ 50 件か 100 件か", "50 件", "計測の名前は今のままでよいか", "ログイン画面の文言はいったん前のままか", "12月29日 – 1月5日", "久我 誠", "テスト環境のログインエラーを直した", "そのコミットを取り消す", "スターマップのログイン"},
		{"es", "50 o 100 filas por página en la exportación", "50", "¿Mantenemos los nombres de los eventos?", "¿El texto anterior en la página de acceso por ahora?", "29 dic – 5 ene", "Andrés Lozano", "Arreglado el error de acceso en pruebas", "revertir ese commit", "Acceso a Starmap"},
	} {
		lang := x.tag[:2]
		page := func(name string, w, h int, set func(*desk.Snapshot)) *bench {
			b := within(t, demo.Normal, name)
			b.d.Speak(x.tag)
			b.m.Speak(words.For(x.tag))
			b.settle()
			b.tt.Close()
			b.tt = ui.NewTester(b.m.Main, float32(w), float32(h))
			// WeCom waits for the next version.
			b.alter(func(s *desk.Snapshot) { s.WeCom = nil })
			if set != nil {
				b.alter(set)
			}
			b.settle()
			return b
		}
		quiet := func(s *desk.Snapshot) { s.Asks, s.Blocked = nil, nil }
		back := func(s *desk.Snapshot) {
			quiet(s)
			at := time.Now().Add(-26 * time.Hour)
			s.Away = &desk.Away{Days: x.days, Decided: []desk.Settled{
				{ID: "d1", Text: x.rows, Who: x.who, At: at, Answer: "words", Said: x.rowsSaid, Begun: true},
				{ID: "d2", Text: x.names, Who: x.who, At: at, Answer: "yes", Change: true},
				{ID: "d3", Text: x.old, Who: x.who, At: at, Answer: "no"},
			}, Did: []desk.Deed{{Text: x.did, Undo: x.undo, By: x.by, At: at}}}
		}
		save(page(pageHome, 1080, 720, nil), "app."+lang, 0, 0, 1080, 720)
		save(page(setLinks, 1080, 720, nil), "apps."+lang, 0, 0, 1080, 720)
		save(page(pageTools, 1080, 720, nil), "tools."+lang, 0, 0, 1080, 720)
		// Each picture once more from a narrow window, to be read on a phone.
		for _, v := range []struct {
			end string
			w   int
		}{{"", 840}, {".phone", 640}} {
			if lang == "es" && v.end != "" {
				v.w = 690 // longer words
			}
			left, wide := float32(233), float32(v.w-233-20)
			save(page(pageDaily, v.w, 1000, nil), "daily."+lang+v.end, left, map[string]float32{"": 385, ".phone": 412}[v.end], wide, 440)
			save(page(pageHome, v.w, 1000, quiet), "board."+lang+v.end, left, 150, wide, 440)
			save(page(pageHome, v.w, 1000, back), "away."+lang+v.end, left, 266, wide, 400)
			mem := page(pageMemory, v.w, 1000, nil)
			mem.ask(map[string]string{"zh": "登录", "en": "sign-in", "ja": "ログイン", "es": "acceso"}[lang])
			mem.click(mem.m.T.Memory.Answer)
			save(mem, "memory."+lang+v.end, left, 48, wide, 440)
			save(page(pageTodos, v.w, 1000, nil), "todos."+lang+v.end, left, 48, wide, 440)
			q := asked[lang]
			save(page(pageFront, v.w, 1000, func(s *desk.Snapshot) {
				x := demo.Fronted(time.Now())
				x.Items, x.Cases = x.Items[:2], nil
				for i, at := range []int{1, 4} {
					x.Items[i].Group, x.Items[i].From, x.Items[i].Lines[0].Text = q[0], q[at], q[at+1]
				}
				x.Items[0].Draft, x.Items[0].Marked, x.Items[0].Basis = q[3], q[3], []string{"docs/files.md"}
				s.Front = x
			}), "front."+lang+v.end, left, 48, wide, 440)
			// The list of chats and the drafts have a column of their own at the left.
			list, room := float32(404), float32(v.w-233-20)
			if c, ok := talks[lang]; ok {
				if v.end != "" {
					room = 480 // else the hour it goes on is cut off
				}
				save(page(pageChats, 404+int(room)+20, 1000, func(s *desk.Snapshot) {
					now := time.Now()
					ago := func(m int) time.Time { return now.Add(-time.Duration(m) * time.Minute) }
					s.Chats = []desk.Chat{
						{ID: "g1", Name: c[0].name, State: desk.Covered, Last: ago(1), Ending: &desk.Ending{Is: desk.EndSent, At: ago(1)}},
						{ID: "g2", Name: c[1].name, State: desk.Yours, Last: ago(2), Until: now.Add(3 * time.Minute)},
						{ID: "g3", Name: c[2].name, State: desk.Covered, Last: ago(9), Ending: &desk.Ending{Is: desk.EndYou, Why: desk.ReasonOpen, Text: c[2].says, At: ago(9)}},
						{ID: "g4", Name: c[3].name, State: desk.Covered, Last: ago(31), Ending: &desk.Ending{Is: desk.EndSent, At: ago(31)}},
					}
					for i := range s.Chats {
						s.Chats[i].App, s.Chats[i].Scope, s.Chats[i].Who, s.Chats[i].By = desk.Lark, desk.Person, s.Chats[i].ID, desk.OnCall
					}
				}), "talks."+lang+v.end, list, 48, room, 260)
			}
			if c, ok := drafts[lang]; ok {
				room := float32(v.w - 233 - 20)
				b := page(pageChats, 404+int(room)+20, 1000, func(s *desk.Snapshot) {
					s.Waiting = nil
					for i, m := range []int{42, 18, 6} {
						at := time.Now().Add(-time.Duration(m) * time.Minute)
						s.Waiting = append(s.Waiting, desk.Wait{ID: c[i].name, App: desk.Lark, Scope: desk.Person, Name: c[i].name, Peer: c[i].name, Text: c[i].says, Type: "text", At: at, From: at})
						if c[i].draft != "" {
							s.Waiting[i].Answer = &desk.Answer{ID: c[i].name, State: "draft", Text: c[i].draft}
						}
					}
				})
				b.waits()
				save(b, "drafts."+lang+v.end, list, 48, room, map[string]float32{"": 420, ".phone": 480}[v.end])
			}
			b := page(pageDaily, v.w, 560, nil)
			b.m.yearOn.Set(2026)
			b.settle()
			b.tt.Key(0, ui.KeyRight)
			b.settle()
			save(b, "year."+lang+v.end, left, 40, wide, 500)
		}
		b := page(pagePeople, 1300, 821, nil)
		b.gather(x.tag)
		save(b, "people."+lang, 213, 92, 1087, 635)
		save(b, "people."+lang+".phone", 960, 92, 340, 440)
	}
}
