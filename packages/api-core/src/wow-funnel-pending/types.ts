/**
 * An unpaid site built as a preview site, standing until it is bought or its review window ends.
 */
export interface WowFunnelPreviewSite {
	blog_id: number;
	site_slug: string;
	/** The address that lets visitors past Coming Soon; empty until the preview's first build is done. */
	share_url?: string;
	/** When the preview is deleted unless it is bought, in Unix seconds; each build and edit moves it later. */
	expires_at: number;
	/** Where its owner buys it, chosen by how it was built; absent for a preview of changes to a live site. */
	launch_url?: string;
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

/**
 * A preview site opened from its claim link.
 */
export interface OpenedPreviewSite {
	blog_id: number;
	/** The address that lets visitors past Coming Soon; null while the site is being set up. */
	preview_url: string | null;
	/** When the preview is deleted unless someone keeps it, as an ISO 8601 date. */
	expires_at: string | null;
}

/**
 * A preview site the user has just claimed.
 */
export interface PreviewSiteClaim {
	blog_id: number;
	site_url: string;
	/** Where the new owner picks a plan to launch it. */
	launch_url: string;
}
