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
	/** When the preview is deleted unless it is bought, in Unix seconds; each build and edit moves it later. */
	expires_at: number;
	/** Where its owner buys it, chosen by how it was built; absent for a preview of changes to a live site. */
	launch_url?: string;
	/** The themes it was asked to install; absent when none were. */
	themes?: WowFunnelPreviewSiteTheme[];
}

/**
 * What anyone can read of a preview site made without an account.
 */
export interface ClaimablePreviewSite {
	ID: number;
	name: string;
	URL: string;
	launch_status?: string;
}

/**
 * What a preview site made without an account starts from. `prompt` titles a blank preview; `themes`
 * names the themes to install, the first of which is activated.
 */
export interface AnonymousPreviewSiteRequest {
	prompt?: string;
	/** As `WowFunnelPreviewSiteTheme.theme` names them, such as `pub/<slug>`. */
	themes?: string[];
	/** Where the visitor came from, for WordPress.com's Tracks. */
	entry?: string;
	/** The visitor's Tracks anonymous ID, to link this visit to the account that keeps the preview. */
	anon_id?: string;
}

/**
 * A preview site made for someone who isn't signed in, held until a person claims it.
 */
export interface AnonymousPreviewSite {
	blog_id: number;
	site_url: string;
	status: 'ready' | 'setting_up';
	/** The share link, which shows the unlaunched site to anyone who has it. Null while setting up. */
	preview_url: string | null;
	/** When the preview is taken down unless someone claims it, in ISO 8601. Null while setting up. */
	expires_at: string | null;
	/**
	 * Opens the claim flow. The claim secret isn't in the reply: the response sets it in an HttpOnly
	 * cookie, `wpcom_preview_claim_<blog_id>`, that later requests about the preview send.
	 */
	claim_url: string;
}

/**
 * How far a preview site made without an account has got. `ready` once its site, theme (installed
 * or failed) and guest key are all done.
 */
export interface PreviewSiteOpenStatus {
	ready: boolean;
	steps: { key: 'site' | 'theme' | 'finish'; done: boolean }[];
}

/**
 * A link that shows an unlaunched preview site, in a frame on wordpress.com, to the browser that can
 * claim it. It works once, for a few minutes.
 */
export interface PreviewSiteGuestLink {
	guest_url: string;
	expires_at: string;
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
