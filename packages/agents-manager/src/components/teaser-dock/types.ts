/** What the teaser shows and links to. The host sets it in `agentsManagerData.teaser`. */
export interface AgentTeaserData {
	/** The experiment arm the teaser's Tracks events record. An older host does not set it. */
	variation?: string;
	/** Where the upgrade button goes. */
	upgradeUrl: string;
	/** The demo video, which the play button opens in a dialog. Without it the teaser shows no video. */
	videoUrl?: string;
	/** The still behind the play button, and the video's poster in the dialog. Absent or empty leaves the browser's default (usually the first frame). */
	posterUrl?: string;
	/** Where "Watch the full tour" goes. Without it the link is hidden. */
	tourUrl?: string;
}
