#!/usr/bin/env bash
# Tidies PR labels and posts Slack notices. Run by .github/workflows/gardening.yml.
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

# The functions below take a PR as the JSON object that GitHub's REST API returns.

clean_labels() {
	local number label
	number=$(jq -r '.number' <<<"$1")
	jq -r --argjson stale "$STALE_LABELS" '.labels[].name | select(IN($stale[])) | @uri' <<<"$1" |
		while read -r label; do
			echo "Removing $label from PR $number"
			# Someone may have removed the label since the PR was read.
			gh api --silent -X DELETE "$API/issues/$number/labels/$label" ||
				echo "::warning::Could not remove $label from PR $number"
		done
}

add_label() {
	gh api --silent -X POST "$API/issues/$(jq -r '.number' <<<"$1")/labels" -f "labels[]=$2"
}

notify_slack() {
	local pr=$1 channel=$2 message=$3 response
	response=$(
		jq --arg channel "$channel" --arg message "$message" '
			def escape: gsub("&"; "&amp;") | gsub("<"; "&lt;") | gsub(">"; "&gt;");
			{
				channel: $channel,
				text: "\($message)\n<\(.html_url)|\(.title | escape)> by \(.user.login)",
				unfurl_links: false,
				unfurl_media: false
			}' <<<"$pr" |
			curl -sS --fail --max-time 30 https://slack.com/api/chat.postMessage \
				-H "Authorization: Bearer $SLACK_TOKEN" \
				-H 'Content-Type: application/json; charset=utf-8' \
				--data-binary @-
	)
	if [ "$(jq -r '.ok' <<<"$response")" != true ]; then
		echo "::error::Slack refused the message: $(jq -r '.error' <<<"$response")"
		return 1
	fi
}

request_input() {
	local pr=$1 channel=$2 message=$3 requested_label=$4
	if jq -e --arg label "$requested_label" 'any(.labels[]; .name == $label)' <<<"$pr" >/dev/null; then
		echo "Input was already requested"
		return
	fi
	notify_slack "$pr" "$channel" "$message"
	add_label "$pr" "$requested_label"
}

sweep_forks() {
	local prs pr
	prs=$(gh api "$API/pulls?state=closed&sort=updated&direction=desc&per_page=100")
	while read -r pr; do
		clean_labels "$pr"
	done < <(jq -c '.[] | select(.head.repo.full_name != .base.repo.full_name)' <<<"$prs")

	# Only the last day's PRs, so that a flag someone removes doesn't keep coming back.
	prs=$(gh api "$API/pulls?state=open&sort=created&direction=desc&per_page=100")
	while read -r pr; do
		echo "Flagging PR $(jq -r '.number' <<<"$pr")"
		add_label "$pr" 'OSS Citizen'
		notify_slack "$pr" "$SLACK_TEAM_CHANNEL" 'An external contributor submitted this PR. Be sure to go welcome them! 👏'
	done < <(jq -c '.[] | select(
		.head.repo.full_name != .base.repo.full_name
		and (.created_at | fromdate) > now - 86400
		and (.author_association | IN("OWNER", "MEMBER", "COLLABORATOR") | not)
		and all(.labels[]; .name != "OSS Citizen")
	)' <<<"$prs")
}

if [ "$GITHUB_EVENT_NAME" = schedule ]; then
	sweep_forks
	exit
fi

pr=$(jq -c '.pull_request' "$GITHUB_EVENT_PATH")
if [ "$(jq -r '.action' "$GITHUB_EVENT_PATH")" = closed ]; then
	clean_labels "$pr"
	exit
fi

case "$(jq -r '.label.name' "$GITHUB_EVENT_PATH")" in
	'[Status] Needs Design')
		request_input "$pr" "$SLACK_DESIGN_CHANNEL" 'Someone would be interested in input from the Design team on this topic.' '[Status] Design Input Requested'
		;;
	'[Status] Needs Design Review')
		request_input "$pr" "$SLACK_DESIGN_CHANNEL" 'Someone is looking for a review from the design team.' '[Status] Design Input Requested'
		;;
	'[Status] Needs Copy Review')
		request_input "$pr" "$SLACK_EDITORIAL_CHANNEL" 'Someone is looking for a review from the Editorial team.' '[Status] Editorial Input Requested'
		;;
esac
