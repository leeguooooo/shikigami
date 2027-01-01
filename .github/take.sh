#!/bin/sh
# Keeps an issue for the person who wants to write its pull request: the label "taken" and a comment that says until when.
# Run by workflows/take.yml. Texts of issues and comments come in as variables and are only compared, never run.
set -eu
HOURS=5
mark='<!-- taken:'
# Who took it, and when (seconds): from the last such comment of the bot. Set by hand: nobody's name, and when the label was set.
claim() {
  got=$(gh api --paginate "repos/$REPO/issues/$1/comments?per_page=100" --jq '.[] | select(.user.login == "github-actions[bot]") | (.body | capture("<!-- taken:(?<who>[A-Za-z0-9-]+) -->").who) as $who | "\($who) \(.created_at | fromdateiso8601)"' | tail -1)
  [ -n "$got" ] || got=$(gh api --paginate "repos/$REPO/issues/$1/timeline?per_page=100" --jq '.[] | select(.event == "labeled" and .label.name == "taken") | "- \(.created_at | fromdateiso8601)"' | tail -1)
  echo "$got"
}
say() { gh issue comment "$1" -R "$REPO" --body "$2"; }
free() {
  gh issue edit "$1" -R "$REPO" --remove-label taken
  [ "$2" = - ] || gh issue edit "$1" -R "$REPO" --remove-assignee "$2" || true
  say "$1" "$3"
}
take() {
  gh issue edit "$NUMBER" -R "$REPO" --add-label taken
  gh issue edit "$NUMBER" -R "$REPO" --add-assignee "$WHO" || true # GitHub does not allow everybody; the label is what counts
  say "$NUMBER" "$mark$WHO -->
@$WHO, this one is yours for $HOURS hours. We will not start on it meanwhile. Open a draft pull request with \`Fixes #$NUMBER\` within that time, and it stays yours as long as that is open. After that we do it ourselves. To give it back, comment \`/drop\`.

这个留给你 $HOURS 小时，这期间我们不动手。先开个草稿 PR，写上 \`Fixes #$NUMBER\`，PR 开着就一直是你的。到时没有 PR，我们就自己做了。不做了就回一句 \`/drop\`。"
}

if [ "$EVENT" = schedule ] || [ "$EVENT" = workflow_dispatch ]; then
  now=$(date +%s)
  for n in $(gh issue list -R "$REPO" --label taken --state open --limit 200 --json number --jq '.[].number'); do
    set -- $(claim "$n")
    [ $# = 2 ] || continue
    [ $((now - $2)) -gt $((HOURS * 3600)) ] || continue
    open=$(gh api --paginate "repos/$REPO/issues/$n/timeline?per_page=100" --jq '.[] | select(.event == "cross-referenced" and .source.issue.pull_request != null and .source.issue.state == "open") | .source.issue.number')
    [ -z "$open" ] || continue
    free "$n" "$1" "No pull request in $HOURS hours, so we do it ourselves now. Have you started already? Say so here.

$HOURS 小时没看到 PR，我们自己做了。你要是已经动手了，在这里说一声。"
  done
  exit 0
fi

taken=no
case " $LABELS " in *" taken "*) taken=yes ;; esac
if [ "$EVENT" = issues ]; then
  # The box of the issue form. GitHub writes [x] or [X] when it is ticked.
  case "$TEXT" in
    *"[x] I want to fix this myself"* | *"[X] I want to fix this myself"*) want=take ;;
    *"[ ] I want to fix this myself"*) want=drop ;;
    *) exit 0 ;;
  esac
else
  case "$(printf %s "$TEXT" | tr -d '\r' | head -1 | sed 's/[[:space:]]*$//')" in
    /take) want=take ;;
    /drop) want=drop ;;
    *) exit 0 ;;
  esac
fi
if [ $want = take ]; then
  if [ $taken = no ]; then take
  elif [ "$EVENT" = issue_comment ]; then
    set -- $(claim "$NUMBER")
    [ "${1:-}" = "$WHO" ] || say "$NUMBER" "Somebody is on this already. 已经有人在做了。"
  fi
elif [ $taken = yes ]; then
  set -- $(claim "$NUMBER")
  [ "${1:-}" != "$WHO" ] || free "$NUMBER" "$WHO" "Open to everybody again. 放开了，谁都可以做。"
fi
