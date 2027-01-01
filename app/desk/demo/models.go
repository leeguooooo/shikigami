package demo

import "github.com/leeguooooo/shikigami/app/desk"

// sortWith has another AI or model sort and find.
func sortWith(s *desk.Snapshot, a desk.Action) error {
	x, ok := s.AI.Of(a.ID)
	if !ok || !x.Ready {
		return errGone
	}
	y := *s.AI
	y.Sorter = &desk.SorterAI{ID: x.ID, Name: x.Name, Model: a.Text}
	if a.Text == desk.OwnModel {
		y.Sorter.Model, y.Sorter.Own = "", true
	}
	s.AI = &y
	return nil
}
