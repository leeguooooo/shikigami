package demo

import (
	"context"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// pluginLines are what a made-up plugin says of itself, the titles of its runs
// and what one of them brought back.
var pluginLines = map[string][6]string{
	"zh-Hans": {"开一组 agent 做一件事", "需要好几个人分工的活", "给导出功能补上测试", "整理接口文档", "升级构建工具", "接口文档整理好了：\n- 补上 12 个接口的说明\n- 3 处和代码对不上，已列在文末"},
	"en":      {"Runs a group of agents on one task", "Work that needs several people's worth of effort", "Add tests for the export", "Tidy the API docs", "Upgrade the build tools", "The API docs are tidy:\n- 12 endpoints described\n- 3 did not match the code, listed at the end"},
	"ja":      {"エージェントのグループでひとつの作業をします", "何人分もの手間がかかる作業", "エクスポートのテストを追加", "API ドキュメントの整理", "ビルドツールの更新", "API ドキュメントを整理しました：\n- 12 件のエンドポイントに説明を追加\n- コードと合わない 3 件を末尾に記載"},
	"es":      {"Pone a un grupo de agentes con una tarea", "Trabajo que pide el esfuerzo de varias personas", "Añadir pruebas a la exportación", "Ordenar la documentación de la API", "Actualizar las herramientas de compilación", "La documentación de la API está en orden:\n- 12 puntos de acceso descritos\n- 3 no coincidían con el código, están al final"},
}

func plugins(scene Scene, now time.Time, lang string) *desk.Plugins {
	if scene == Empty || scene == Fresh {
		return nil
	}
	l := pluginLines[lang]
	return &desk.Plugins{
		Items: []desk.Plugin{{Name: "crew", Path: "/Users/demo/code/crew", Ready: true, About: l[0], When: l[1]}},
		Runs: []desk.PluginRun{
			{ID: "7c1d20aa", Plugin: "crew", Title: l[2], State: "accepted", At: now.Add(-12 * time.Minute)},
			{ID: "5e0b93f1", Plugin: "crew", Title: l[3], State: "completed", At: now.Add(-26 * time.Hour), Result: true},
			{ID: "19af6c04", Plugin: "crew", Title: l[4], State: "unknown", At: now.Add(-73 * time.Hour)},
		},
	}
}

func (d *Service) PluginResult(ctx context.Context, run string) (desk.PluginResult, error) {
	if err := d.wait(ctx); err != nil {
		return desk.PluginResult{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if run != "5e0b93f1" {
		return desk.PluginResult{}, errGone
	}
	return desk.PluginResult{Text: pluginLines[d.lang][5]}, nil
}
