package demo

import (
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// crowd is a made-up user who knows many people: for the pictures of the page
// of people. Nobody in it exists.
type crowd struct {
	// Near to far. A name of life has what they are to the user after a colon,
	// one of work the team, and a star who leads it.
	life, work [3]string
	friend     friend
}

// friend is the one whose card is open.
type friend struct {
	call, met, about, gist, habit, city string
	things                              [4]string
	quote                               string // on the first of the things
	// The groups they share with the user, and who else is there.
	rooms   [2][2]string
	matters [2]string
}

var crowds = map[string]crowd{
	"zh-Hans": {
		life: [3]string{
			"程野:健身搭子,苏晚棠:闺蜜,老柯:大学室友,姜小鱼:表妹",
			"许知秋:高中同学,罗一舟:钓友,唐果:瑜伽班,温时也:前同事,贺兰山:徒步队,沈阿姨:邻居,梁小满:发小,郁金:读书会,宋栗:大学同学,何大江:钓友",
			"白桃:瑜伽班,江北望:高中同学,顾小北:徒步队,陆鸣:羽毛球,叶知微:读书会,方糖:烘焙课,乔木:羽毛球,杜若:徒步队,莫听雨:大学同学,夏至:烘焙课,钟意:羽毛球,阮星河:读书会,邵小楼:高中同学,简宁:徒步队,薄荷:瑜伽班,戚风:烘焙课",
		},
		work: [3]string{
			"陈望舒:产品组*,秦川:后端组*,云朵:设计组,齐思远:后端组,高远:前端组*",
			"许砚:后端组,季风:前端组,林深:产品组,施展:测试组*,于归:设计组*,伍月:运营组*,安可:前端组,裴然:后端组,鲁冬:运维组*,章鱼:测试组",
			"童谣:运营组,古月:设计组,严冬:后端组,左岸:前端组,关山:运维组,万舟:后端组,丁香:运营组,石头:测试组,毛豆:前端组,黎未:产品组,申屠:运维组,水墨:设计组,向晚:运营组,葛朵:产品组,闻笛:测试组,冉冉:前端组",
		},
		friend: friend{call: "阿野", met: "健身房认识的，约着一起练", about: "教练说的话从来不听", gist: "健身搭子，每周三晚上一起练。最近在约周末去水库钓鱼", habit: "打字，别发语音", city: "杭州",
			things: [4]string{"卧推破了一百公斤，当场请你吃了碗牛肉面", "带你去水库夜钓，鱼没上钩，蚊子喂饱了", "吃火锅要点鸳鸯锅，辣的那半从来不碰", "柴犬叫「工资」，一撒手就没影"}, quote: "一百！走，牛肉面我请",
			rooms: [2][2]string{{"水库钓鱼群", "罗一舟,何大江,贺兰山"}, {"周三练腿群", "老柯,陆鸣"}}, matters: [2]string{"周末去水库钓鱼", "给工资约疫苗"}},
	},
	"en": {
		life: [3]string{
			"Rory:gym buddy,Priya:close friend,Gus:roommate at university,Tilly:cousin",
			"Ned:school friend,Cal:fishing friend,Juno:yoga class,Theo:former colleague,Wes:hiking group,Mrs Finch:neighbour,Nell:childhood friend,Ivy:book club,Abe:university friend,Hank:fishing friend",
			"Posy:yoga class,Rafe:school friend,Dot:hiking group,Lars:badminton,Maeve:book club,Poppy:baking class,Jude:badminton,Fern:hiking group,Saul:university friend,June:baking class,Kit:badminton,Skye:book club,Bram:school friend,Anya:hiking group,Minty:yoga class,Gale:baking class",
		},
		work: [3]string{
			"Nadia:Product*,Cole:Backend,Skyler:Design,Evan:Backend,Hugo:Web*",
			"Inez:Backend,Milo:Web,Forrest:Product,Dana:QA*,Willa:Design*,May:Sales*,Andy:Web,Perry:Backend,Lou:Data*,Otto:QA",
			"Lyra:Sales,Gwen:Design,Ansel:Backend,Zoe:Web,Pete:Data,Miles:Backend,Lila:Sales,Rocky:QA,Bea:Web,Dawn:Product,Stu:Data,Inka:Design,Eve:Sales,Clem:Product,Piper:QA,Remy:Web",
		},
		friend: friend{call: "Ro", met: "Met at the gym, and trained together since", about: "Never listens to the coach", gist: "Gym buddy, you train together on Wednesday evenings. Lately planning a fishing weekend at the reservoir", habit: "Write, no voice messages", city: "Bristol",
			things: [4]string{"Benched 100 kg and bought you noodles on the spot", "Took you night fishing. No fish, but the mosquitoes ate well", "Orders the hot pot half spicy and never touches that half", "Has a Shiba called Payday, gone the moment you let go"}, quote: "One hundred! Come on, noodles are on me",
			rooms: [2][2]string{{"Reservoir fishing", "Cal,Hank,Wes"}, {"Leg day Wednesday", "Gus,Lars"}}, matters: [2]string{"Fishing at the weekend", "Vaccination for Payday"}},
	},
	"ja": {
		life: [3]string{
			"朝比奈:ジム仲間,水瀬:親友,柄本:大学のルームメイト,小鳥遊:いとこ",
			"秋庭:高校の友人,入江:釣り仲間,果林:ヨガ教室,時任:元同僚,山吹:登山会,沈丁さん:近所,小満:幼なじみ,郁田:読書会,栗原:大学の友人,大江:釣り仲間",
			"桃井:ヨガ教室,北見:高校の友人,小北:登山会,陸奥:バドミントン,葉室:読書会,佐東:パン教室,高木:バドミントン,杜野:登山会,雨宮:大学の友人,夏目:パン教室,鐘ヶ江:バドミントン,星川:読書会,小暮:高校の友人,簡野:登山会,萩尾:ヨガ教室,風間:パン教室",
		},
		work: [3]string{
			"望月:企画*,川瀬:開発,雲居:設計,斉木:開発,高遠:Web*",
			"硯川:開発,季村:Web,深林:企画,展野:QA*,帰山:設計*,伍代:運営*,安達:Web,羽田:開発,冬木:基盤*,章野:QA",
			"堂島:運営,古月:設計,厳島:開発,岸本:Web,関山:基盤,船越:開発,千代田:運営,石塚:QA,豆田:Web,早見:企画,申谷:基盤,墨田:設計,向井:運営,葛葉:企画,笛吹:QA,原田:Web",
		},
		friend: friend{call: "ヒナ", met: "ジムで知り合い、それから一緒に通っている", about: "コーチの言うことは聞かない", gist: "ジム仲間で、毎週水曜の夜に一緒に鍛えている。最近は週末にダムへ釣りに行く相談", habit: "文字で。ボイスメッセージは避ける", city: "福岡",
			things: [4]string{"ベンチプレス 100 キロを達成し、その場でラーメンをおごってくれた", "ダムの夜釣りに連れて行ってくれた。釣果ゼロ、蚊だけ満腹", "火鍋は必ず二色、辛いほうには手をつけない", "柴犬の名前は「給料」。手を離すとすぐ消える"}, quote: "100！よし、ラーメンおごる",
			rooms: [2][2]string{{"ダム釣り部", "入江,大江,山吹"}, {"水曜は脚の日", "柄本,陸奥"}}, matters: [2]string{"週末のダム釣り", "給料の予防接種"}},
	},
	"es": {
		life: [3]string{
			"Nicolás:compañero de gimnasio,Abril:amiga íntima,Tano:compañero de piso,Lía:prima",
			"Otto:amigo del colegio,Saúl:amigo de pesca,Uma:clase de yoga,Teo:antiguo colega,Blas:grupo de senderismo,Doña Pura:vecina,Mina:amiga de la infancia,Iris:club de lectura,Gael:amigo de la universidad,Paco:amigo de pesca",
			"Alba:clase de yoga,Noel:amigo del colegio,Zoe:senderismo,Lino:bádminton,Vera:club de lectura,Dulce:repostería,Álex:bádminton,Flor:senderismo,Hugo:universidad,Sol:repostería,Ada:bádminton,Estela:club de lectura,Bruno:amigo del colegio,Ana:senderismo,Menta:clase de yoga,Aura:repostería",
		},
		work: [3]string{
			"Carla:Marca*,Iván:Datos,Nube:Diseño,Darío:Datos,Marc:Web*",
			"Inés:Datos,Eolo:Web,Silvia:Marca,Rita:QA*,Elsa:Diseño*,Maya:Ventas*,Andrés:Web,Pere:Datos,Luis:Redes*,Pol:QA",
			"Lira:Ventas,Vega:Diseño,Aitor:Datos,Olga:Web,Roque:Redes,Mila:Datos,Lila:Ventas,Pedro:QA,Bea:Web,Aldara:Marca,Simón:Redes,Tina:Diseño,Noa:Ventas,Hiedra:Marca,Dani:QA,Remei:Web",
		},
		friend: friend{call: "Nico", met: "Del gimnasio, entrenáis juntos desde entonces", about: "Nunca hace caso al entrenador", gist: "Compañero de gimnasio, entrenáis los miércoles por la tarde. Últimamente prepara un fin de semana de pesca en el embalse", habit: "Por escrito, sin audios", city: "Zaragoza",
			things: [4]string{"Levantó 100 kg en banca y te invitó a unos fideos", "Te llevó a pescar de noche. Ni un pez, pero los mosquitos cenaron bien", "Pide la sopa mitad picante y esa mitad ni la toca", "Tiene un shiba que se llama Nómina y se escapa en cuanto lo sueltas"}, quote: "¡Cien! Venga, los fideos los pago yo",
			rooms: [2][2]string{{"Pesca en el embalse", "Saúl,Paco,Blas"}, {"Miércoles de pierna", "Tano,Lino"}}, matters: [2]string{"Pesca el fin de semana", "Vacuna de Nómina"}},
	},
}

// Crowded is the page of people of somebody who knows more than sixty, and the
// name of the one whose card is worth a look.
func Crowded(lang string, now time.Time) (*desk.Net, string) {
	w := crowds[lang]
	ago := func(days int) time.Time { return now.AddDate(0, 0, -days) }
	said := func(what, text string) desk.Part { return desk.Part{What: what, Text: text, Sure: true, By: "said"} }
	x := &desk.Net{Back: now.AddDate(0, -8, 0)}
	x.Counted.State, x.Counted.Often = "done", 8
	leads := map[string][2]string{}
	add := func(c desk.Circle, app string, ring int, list string) {
		for i, one := range strings.Split(list, ",") {
			name, of, _ := strings.Cut(one, ":")
			of, lead := strings.CutSuffix(of, "*")
			key := fmt.Sprintf("%s:%s%d-%d", app, c, ring, i)
			side := desk.Side{Circle: c, App: app, Key: key, Name: name}
			k := desk.Known{ID: key, Name: name, Groups: 1 + i%4, Talk: &desk.Talk{Ring: ring}, Accounts: []desk.Handle{{Key: key, App: app, Name: name, By: "main"}}}
			if ring < 3 {
				day := (i*3 + 1) * ring
				k.Talk.Last, k.Talk.Days = ago(day%27).Format(time.DateOnly), max(1, 22/ring/ring-i*2)
			}
			switch {
			case c == desk.Life:
				side.Parts = []desk.Part{{What: "relation", Text: of, Sure: true, By: "read", Kind: "friend"}}
			case lead:
				k.Lead = 2
				leads[of] = [2]string{key, name}
				side.Parts = []desk.Part{said("team", of)}
			default:
				side.Parts = []desk.Part{said("team", of)}
			}
			k.Sides = []desk.Side{side}
			x.People = append(x.People, k)
		}
	}
	for i := range 3 {
		add(desk.Life, "wechat", i+1, w.life[i])
		add(desk.Work, "lark", i+1, w.work[i])
	}
	for i := range x.People {
		side := &x.People[i].Sides[0]
		if side.Circle != desk.Work || x.People[i].Lead > 0 {
			continue
		}
		if to, ok := leads[side.Parts[0].Text]; ok {
			side.Parts = append(side.Parts, desk.Part{What: "boss", Text: to[1], To: to[0], Sure: true, By: "book"})
		}
	}
	f, k := w.friend, &x.People[0]
	k.Sides[0].Parts = append(k.Sides[0].Parts, said("call", f.call), said("met", f.met), said("about", f.about), said("city", f.city), desk.Part{What: "tone", Text: "casual", By: "read"}, desk.Part{What: "pron", Text: "he", By: "read"})
	k.Gist = desk.Gist{Key: k.ID, Text: f.gist, By: "read"}
	for i, text := range f.things {
		m := desk.Impression{ID: fmt.Sprint("c", i), Text: text, At: ago([]int{6, 19, 33, 52}[i]), By: "read", Sure: true, App: "wechat"}
		if i == 0 {
			m.Quote = []desk.Quoted{{Text: f.quote}}
		}
		k.Moments = append(k.Moments, m)
	}
	k.Own = []desk.Number{{ID: "ch", What: "habit", Text: f.habit, Sure: true, By: "read", App: "wechat", At: ago(14)}}
	for i, r := range f.rooms {
		in := desk.Room{Chat: fmt.Sprintf("wechat:%d@chatroom", i+1), Name: r[0]}
		k.Rooms = append(k.Rooms, in)
		for j := range x.People {
			if slices.Contains(strings.Split(r[1], ","), x.People[j].Name) {
				x.People[j].Rooms = append(x.People[j].Rooms, in)
			}
		}
	}
	portraits(x)
	x.Faces[k.ID] = "c4.png"
	return x, k.Name
}

// Together is the map around the one whose card is open.
func Together(x *desk.Net, lang string, now time.Time) desk.Around {
	w, k := crowds[lang].friend, x.People[0]
	at := desk.Moment{Time: now.AddDate(0, 0, -1)}
	from := []desk.Whence{{Kind: "chat", App: "wechat", Name: w.rooms[0][0], At: at, Made: "ai", Ref: "wechat:1@chatroom"}}
	tie := desk.Bond{Why: "with", At: at}
	a := desk.Around{Centre: &desk.Mote{Kind: "person", Ref: k.ID, ID: k.ID, Name: k.Name, N: 2, At: at, Origins: from}}
	a.Near = []desk.Mote{
		{Kind: "matter", Ref: "w1", ID: "w1", Name: w.matters[0], State: "waits", Waits: "me", Tie: tie, Close: 1, Origins: from},
		{Kind: "matter", Ref: "w2", ID: "w2", Name: w.matters[1], State: "done", Tie: tie, Close: .8, Origins: from},
		{Kind: "chat", Ref: "wechat:1@chatroom", Name: w.rooms[0][0], Tie: desk.Bond{Why: "together", N: 2, At: at}, Close: .7},
	}
	for _, p := range x.People {
		if len(a.Near) < 5 && slices.Contains(strings.Split(w.rooms[0][1], ","), p.Name) {
			a.Near = append(a.Near, desk.Mote{Kind: "person", Ref: p.ID, ID: p.ID, Name: p.Name, Tie: desk.Bond{Why: "together", N: 2, At: at}, Close: .6})
		}
	}
	return a
}
