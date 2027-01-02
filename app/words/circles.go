package words

import "fmt"

type Connections struct {
	Hints, Spouse, Rejected, Reset string
	Ask                            func(string, string, string) string
	Topics                         map[string]string
}

// Shared by the desktop and paired phone. The labels describe groups, not
// an assertion that a contact is related, a classmate or a close friend.
func (t *Text) Connections() Connections {
	i := map[string]int{"zh-Hans": 1, "ja": 2, "es": 3}[t.Locale]
	topics := map[string]string{}
	for k, v := range map[string][4]string{
		"family":       {"Family", "亲友群", "家族", "Familia"},
		"parents":      {"Parents", "家长群", "保護者", "Familias del colegio"},
		"primary":      {"Primary school", "小学群", "小学校", "Primaria"},
		"primaryClass": {"Primary school classmates", "小学同学群", "小学校の同級生", "Clase de primaria"},
		"school":       {"School", "学校群", "学校", "Centro educativo"},
		"classmate":    {"Classmates", "同学群", "同級生", "Compañeros de clase"},
		"gaming":       {"Games", "游戏群", "ゲーム", "Videojuegos"},
		"work":         {"Work", "工作群", "仕事", "Trabajo"},
		"neighbor":     {"Neighborhood", "邻里群", "ご近所", "Vecindario"},
	} {
		topics[k] = v[i]
	}
	return Connections{
		Hints:    [4]string{"Shared groups · inferred from names", "共同群聊 · 按群名推测", "共通のグループ名から推測", "Grupos en común · según el nombre"}[i],
		Spouse:   [4]string{"Spouse", "配偶", "配偶者", "Cónyuge"}[i],
		Rejected: [4]string{"Not a couple", "已排除夫妻关系", "夫婦ではない", "No son pareja"}[i],
		Reset:    [4]string{"Undo", "撤回判断", "取り消す", "Deshacer"}[i],
		Ask: func(a, b, name string) string {
			return fmt.Sprintf([4]string{"From “%s” and “%s”: married to %s?", "按「%s」「%s」这两个称呼推测，和%s是夫妻吗？", "「%s」「%s」という呼び名から、%s と夫婦ですか？", "Por los nombres «%s» y «%s», ¿está casado con %s?"}[i], a, b, name)
		},
		Topics: topics,
	}
}
