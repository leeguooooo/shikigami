package words

import "github.com/leeguooooo/shikigami/app/desk"

// PhoneQuestion names the operation as well as the target returned by the Mac.
func (t *Text) PhoneQuestion(a desk.Action) Question {
	if a.Do == desk.ForgetThing {
		q := t.Ask[a.Do]
		heading := q.Title("")
		q.Title = func(name string) string { return heading + " " + name }
		return q
	}
	i := map[string]int{"zh-Hans": 1, "ja": 2, "es": 3}[t.Locale]
	var title, action [4]string
	switch a.Do {
	case desk.OtherThing:
		title = [4]string{"Keep %s separate?", "将%s保留为两件事？", "%s を別の件として扱いますか？", "¿Mantener %s separados?"}
		action = [4]string{"Keep separate", "保留两件", "別の件にする", "Mantener separados"}
	case desk.NoteLink, desk.SameThing:
		title = [4]string{"Merge %s?", "确认合并%s？", "%s を統合しますか？", "¿Combinar %s?"}
		action = [4]string{"Merge", "合并", "統合", "Combinar"}
	case desk.NotePart, desk.SplitThing:
		title = [4]string{"Split %s?", "确认拆分%s？", "%s を分けますか？", "¿Separar %s?"}
		action = [4]string{"Split", "拆分", "分ける", "Separar"}
	case desk.NoteKin:
		title = [4]string{"Reset the relationship for %s?", "清除%s的关系确认？", "%s の関係をリセットしますか？", "¿Restablecer la relación de %s?"}
		action = [4]string{"Reset", "清除", "リセット", "Restablecer"}
	case desk.NoteSet, desk.NameThing:
		if a.Text == "" || a.Text == "-" {
			title = [4]string{"Clear this value for %s?", "清除%s的这项内容？", "%s のこの項目を消しますか？", "¿Borrar este dato de %s?"}
			action = [4]string{"Clear", "清除", "消去", "Borrar"}
		} else {
			title = [4]string{"Update %s?", "确认修改%s？", "%s を変更しますか？", "¿Modificar %s?"}
			action = [4]string{"Save", "保存", "保存", "Guardar"}
		}
	default:
		return Question{}
	}
	return Question{Title: named(title[i]), Body: body([4]string{"This changes the data on your paired Mac.", "确认后会修改配对 Mac 上的资料。", "ペアリングした Mac のデータを変更します。", "Se modificarán los datos del Mac enlazado."}[i]), Yes: action[i], Danger: true}
}
