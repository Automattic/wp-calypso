#!/usr/bin/env bash
# Removes status labels from closed PRs, and flags PRs from outside contributors. Run by .github/workflows/gardening.yml.
set -euo pipefail

API="repos/$GITHUB_REPOSITORY"

STALE_LABELS='[
	"[Status] Ready to Merge",
	"[Status] Needs Review",
	"[Status] Needs Team Review",
	"[Status] In Progress",
	"[Status] Needs Author Reply",
	"[Status] Needs Design",
	"[Status] Needs Design Review",
	"[Status] Design Input Requested",
	"[Status] Needs i18n Review",
	"[Status] String Freeze",
	"[Status] Needs Copy Review",
	"[Status] Editorial Input Requested",
	"[Status] Stale"
]'

clean_labels() {
	local prs number label
	prs=$(gh api "$API/pulls?state=closed&sort=updated&direction=desc&per_page=100")
	while read -r number label; do
		echo "Removing $label from PR $number"
		# Someone may have removed the label in the meantime.
		gh api --silent -X DELETE "$API/issues/$number/labels/$label" ||
			echo "::warning::Could not remove $label from PR $number"
	done < <(jq -r --argjson stale "$STALE_LABELS" '.[]
		| select((.closed_at | fromdate) > now - 86400)
		| .number as $number
		| .labels[].name
		| select(IN($stale[]))
		| "\($number) \(@uri)"' <<<"$prs")
}

announce() {
	local response
	response=$(
		jq --arg channel "$SLACK_TEAM_CHANNEL" '
			def escape: gsub("&"; "&amp;") | gsub("<"; "&lt;") | gsub(">"; "&gt;");
			{
				channel: $channel,
				text: "An external contributor submitted this PR. Be sure to go welcome them! 👏\n<\(.html_url)|\(.title | escape)> by \(.user.login)",
				unfurl_links: false,
				unfurl_media: false
			}' <<<"$1" |
			curl -sS --fail --max-time 30 --retry 3 https://slack.com/api/chat.postMessage \
				-H "Authorization: Bearer $SLACK_TOKEN" \
				-H 'Content-Type: application/json; charset=utf-8' \
				--data-binary @-
	)
	if [ "$(jq -r '.ok' <<<"$response")" != true ]; then
		echo "::error::Slack refused the message: $(jq -r '.error' <<<"$response")"
		return 1
	fi
}

flag_outside_contributors() {
	local prs pr number
	prs=$(gh api "$API/pulls?state=open&sort=created&direction=desc&per_page=100")
	# Only the last day's PRs, so that a label someone removes doesn't keep coming back.
	while read -r pr; do
		number=$(jq -r '.number' <<<"$pr")
		echo "Flagging PR $number"
		# Announce first, so that a PR whose message fails is retried by the next run.
		announce "$pr"
		gh api --silent -X POST "$API/issues/$number/labels" -f 'labels[]=OSS Citizen'
	done < <(jq -c '.[] | select(
		.head.repo.full_name != .base.repo.full_name
		and (.created_at | fromdate) > now - 86400
		and (.author_association | IN("OWNER", "MEMBER", "COLLABORATOR") | not)
		and all(.labels[]; .name != "OSS Citizen")
	)' <<<"$prs")
}

clean_labels
flag_outside_contributors
