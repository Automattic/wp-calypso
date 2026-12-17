/**
 * A theme the preview was asked to install, and how far that has got. WordPress.com installs them
 * after the site is built, one at a time.
 */
export interface WowFunnelPreviewSiteTheme {
	/** As it was asked for: `pub/<slug>`, `premium/<slug>`, a WordPress.org slug, or a GitHub URL. */
	theme: string;
	status: 'installing' | 'installed' | 'failed';
	/** Whether it's the site's theme now: the first theme asked for is activated once installed. */
	active?: boolean;
	error?: string;
}

/**
 * An unpaid site built as a preview site, standing until it is bought or its review window ends.
 */
export interface WowFunnelPreviewSite {
	blog_id: number;
	site_slug: string;
	/** The address that lets visitors past Coming Soon; empty until the preview's first build is done. */
	share_url?: string;
	/** When the preview ends unless it is bought, in Unix seconds; each build and edit moves it later. */
	expires_at: number;
	/**
	 * What happens at `expires_at` unless it is bought: it is deleted, or it goes back to being a
	 * free site that keeps its posts, pages and media (a preview an agent made). Absent from servers
	 * that predate it, where a preview is always deleted.
	 */
	at_end?: 'deleted' | 'free_site';
	/**
	 * What its owner deleting it does: it is deleted, or, for a free site its owner turned into a
	 * preview, it goes back to being that free site. Absent from servers that predate it.
	 */
	on_delete?: 'deleted' | 'free_site';
	/** Where its owner buys it, chosen by how it was built; absent for a preview of changes to a live site. */
	launch_url?: string;
	/** The themes it was asked to install; absent when none were. */
	themes?: WowFunnelPreviewSiteTheme[];
}

/**
 * The user's standing preview sites, listed apart from the pending site because a user may have
 * several and they never hold the funnel's one-site pointer. Absent when there are none.
 */
interface WowFunnelPreviewSites {
	preview_sites?: WowFunnelPreviewSite[];
}

/**
 * The unpaid site a WoW funnel has built for the user, held until they check out.
 *
 * A user has at most one. `funnel_slug` and `funnel_args` are the run's own identity, which is
 * what re-entering the funnel needs to resume that run rather than start another.
 */
export interface WowFunnelPendingSite extends WowFunnelPreviewSites {
	pending: true;
	blog_id: number;
	site_slug: string;
	funnel_slug: string;
	funnel_args: Record< string, string >;
}

export type WowFunnelPending =
	WowFunnelPendingSite | ( { pending: false } & WowFunnelPreviewSites );
