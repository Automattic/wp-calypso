import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import { addQueryArgs } from '@wordpress/url';
import { urlToSlug } from 'calypso/lib/url';
import wpcom from 'calypso/lib/wp';
import { pollUntil } from './poll-until';
import { createWowFunnelSite } from './wow-funnel-site';
import type { WowFunnelPending } from '@automattic/api-core';

/**
 * "Try this theme": a new preview site with a WordPress.com theme active, made from the theme
 * showcase (see client/my-sites/themes/theme-options.js) so the visitor can look around a site of
 * their own on the theme before buying anything.
 *
 * A preview site is an unpaid, Coming Soon Atomic site in the `preview` WoW funnel, built blank on
 * the theme the funnel args name. The server takes a ready-made site from the fleet when it can,
 * and switches it to the theme.
 *
 * A signed-in visitor's preview is made with /sites/new and opened in the dashboard. A visitor
 * who isn't signed in gets one from POST wow-funnel/preview-sites/anonymous instead: it's held by
 * WordPress.com's landing-page app until they keep it, through /setup/claim-preview, by signing up.
 */

/** The funnel WordPress.com makes preview sites in. */
export const PREVIEW_FUNNEL = 'preview';

/** What to try, from the flow's URL: `?theme=<slug>[&style_variation=<slug>]`. */
export type TryThemeRequest = {
	theme: string;
	styleVariation?: string;
};

/** The site made for a request, remembered so a reload waits on it rather than making another. */
export type TryThemeSite = {
	siteId: number;
	siteSlug: string;
	/** The stylesheet the site was asked to switch to, as /sites/new was given it. */
	stylesheet?: string;
};

/** How the theme's install on the site ended. */
export type TryThemeInstall = 'active' | 'failed' | 'timeout';

/** Why a site could not be made, in the terms the step explains it to the visitor. */
export type TryThemeFailure =
	// The account has as many previews as it may keep: 1 before the email is confirmed.
	| 'unverified_limit'
	// The account has as many previews as it may keep, with its email confirmed.
	| 'limit'
	// Too many previews made in a short time, or one is still being made for the account.
	| 'rate_limited'
	// The server won't make this theme a preview, or won't make this account one.
	| 'unavailable'
	// Anything else.
	| 'failed';

const SESSION_KEY = 'try-theme-site';
const ANONYMOUS_SESSION_KEY = 'try-theme-anonymous-preview';

/** Where an anonymous preview came from, for the server's Tracks (`landing_entry`). */
export const TRY_THEME_ENTRY = 'theme-showcase';

/**
 * A preview made for a visitor who isn't signed in. They can look at it, and keep it by signing up.
 */
export type AnonymousTryThemePreview = {
	blogId: number;
	siteUrl: string;
	status: 'ready' | 'setting_up';
	/** The share link, which shows the unlaunched site without signing in. Null while setting up. */
	previewUrl: string | null;
	/** When the preview is taken down unless kept, in ISO 8601. Null while setting up. */
	expiresAt: string | null;
	/**
	 * Opens the claim flow. It holds no secret: the create reply set the claim secret in an HttpOnly
	 * cookie, `wpcom_preview_claim_<blog_id>`, that the claim request reads.
	 */
	claimUrl: string;
	/** When this tab made it, in milliseconds, so a reload doesn't wait for the theme again. */
	createdAt: number;
};

/** The anonymous create's reply. */
type AnonymousPreviewReply = {
	blog_id?: number;
	site_url?: string;
	status?: string;
	preview_url?: string | null;
	expires_at?: string | null;
	claim_url?: string;
};

/** A theme or style variation slug, as the showcase links them: anything else is not a slug. */
const SLUG = /^[a-z0-9][a-z0-9_-]*$/i;

/**
 * The theme and style variation to try, read off the flow's URL, or null without a theme.
 * @param query The flow's query string.
 * @returns What to try.
 */
export function getTryThemeRequest( query: URLSearchParams ): TryThemeRequest | null {
	const theme = query.get( 'theme' )?.trim() ?? '';
	if ( ! SLUG.test( theme ) ) {
		return null;
	}
	const styleVariation = query.get( 'style_variation' )?.trim() ?? '';
	return SLUG.test( styleVariation ) ? { theme, styleVariation } : { theme };
}

/** A WordPress.com theme as the preview's `themes` arg names it: `pub/<slug>` or `premium/<slug>`. */
const WPCOM_STYLESHEET = /^(pub|premium)\/[a-z0-9][a-z0-9_-]*$/i;

/**
 * The theme's WordPress.com stylesheet, `pub/<slug>` or `premium/<slug>`, which the preview is made
 * on. Read from the themes API, since the showcase links the slug alone; a theme it can't read is
 * taken to be a free one.
 * @param theme The theme's slug.
 * @returns The stylesheet.
 */
export async function getTryThemeStylesheet( theme: string ): Promise< string > {
	return ( await getTryThemeDetails( theme ) ).stylesheet;
}

/** What the step reads about the theme from the themes API. */
export interface TryThemeDetails {
	/** Its stylesheet (getTryThemeStylesheet()). */
	stylesheet: string;
	/** Its tier's slug, such as `free` or `premium`, when the API gave one. */
	tier?: string;
	/** Its display name, when the API gave one. */
	name?: string;
	/** Its screenshot's URL, when the API gave one. */
	screenshot?: string;
	/** Its style variations' slugs and titles, when the API gave any. */
	styleVariations?: { slug: string; title: string }[];
}

/**
 * The theme's stylesheet, tier, name and screenshot, from the themes API. A theme it can't read is taken to be a
 * free one, with no tier.
 * @param theme The theme's slug.
 * @returns What is known of it.
 */
export async function getTryThemeDetails( theme: string ): Promise< TryThemeDetails > {
	try {
		const {
			stylesheet,
			theme_tier: themeTier,
			name,
			screenshot,
			style_variations: styleVariations,
		} = ( await wpcom.req.get( `/themes/${ encodeURIComponent( theme ) }`, {
			apiVersion: '1.2',
		} ) ) as {
			stylesheet?: string;
			theme_tier?: { slug?: unknown };
			name?: unknown;
			screenshot?: unknown;
			style_variations?: unknown;
		};
		const variations = Array.isArray( styleVariations )
			? styleVariations.filter(
					( variation ): variation is { slug: string; title: string } =>
						typeof variation?.slug === 'string' && typeof variation?.title === 'string'
				)
			: [];
		const tier = typeof themeTier?.slug === 'string' && themeTier.slug ? themeTier.slug : undefined;
		return {
			stylesheet: stylesheet && WPCOM_STYLESHEET.test( stylesheet ) ? stylesheet : `pub/${ theme }`,
			...( tier ? { tier } : {} ),
			...( typeof name === 'string' && name ? { name } : {} ),
			...( typeof screenshot === 'string' && screenshot ? { screenshot } : {} ),
			...( variations.length
				? { styleVariations: variations.map( ( { slug, title } ) => ( { slug, title } ) ) }
				: {} ),
		};
	} catch {
		// Fall through: the server says if the theme isn't one it can use.
	}
	return { stylesheet: `pub/${ theme }` };
}

/**
 * The URL of a rendered preview of a theme in one of its style variations, as the theme showcase
 * shows it, for mShots to take a screenshot of.
 * @param stylesheet     The theme's stylesheet (getTryThemeStylesheet()).
 * @param variationTitle The style variation's title.
 * @returns The block previews URL.
 */
export function getTryThemeVariationPreviewUrl(
	stylesheet: string,
	variationTitle: string
): string {
	return addQueryArgs( 'https://public-api.wordpress.com/wpcom/v2/block-previews/site', {
		stylesheet,
		style_variation: variationTitle,
		use_screenshot_overrides: true,
		viewport_height: 1040,
	} );
}

/**
 * The style variation to send when making the preview: the request's, unless it is the theme's
 * default, which needs nothing applied.
 * @param styleVariation The variation's slug from the request, if any.
 * @returns Args holding `style_variation`, or none.
 */
function getStyleVariationArgs( styleVariation?: string ): { style_variation?: string } {
	return styleVariation && styleVariation !== 'default' ? { style_variation: styleVariation } : {};
}

/**
 * The preview funnel's args: a blank preview, switched to the first of `themes` once it's built,
 * in the style variation asked for.
 * @param stylesheet The theme's stylesheet (getTryThemeStylesheet()).
 * @param styleVariation The style variation's slug, if any.
 * @returns Args for /sites/new's `wow_funnel_args`.
 */
export function getTryThemeFunnelArgs(
	stylesheet: string,
	styleVariation?: string
): Record< string, string | string[] > {
	return { source: 'blank', themes: [ stylesheet ], ...getStyleVariationArgs( styleVariation ) };
}

const getRequestKey = ( { theme, styleVariation = '' }: TryThemeRequest ) =>
	`${ theme }:${ styleVariation }`;

/**
 * The site this tab made for a request, if it made one: a reload, or the visitor coming back to
 * the page, waits on that site instead of making another.
 * @param request What to try.
 * @returns The site, or null.
 */
export function getRememberedTryThemeSite( request: TryThemeRequest ): TryThemeSite | null {
	try {
		const stored = JSON.parse( window.sessionStorage.getItem( SESSION_KEY ) ?? 'null' );
		if (
			stored?.key === getRequestKey( request ) &&
			Number( stored.siteId ) > 0 &&
			typeof stored.siteSlug === 'string'
		) {
			return {
				siteId: Number( stored.siteId ),
				siteSlug: stored.siteSlug,
				...( typeof stored.stylesheet === 'string' ? { stylesheet: stored.stylesheet } : {} ),
			};
		}
	} catch {
		// Unreadable or unavailable storage: make a new site.
	}
	return null;
}

function rememberTryThemeSite( request: TryThemeRequest, site: TryThemeSite ) {
	try {
		window.sessionStorage.setItem(
			SESSION_KEY,
			JSON.stringify( { key: getRequestKey( request ), ...site } )
		);
	} catch {
		// Without storage a reload makes another site, which the account's limits still bound.
	}
}

/**
 * Forgets the site made for a request, once the visitor has been sent to it.
 */
export function forgetTryThemeSite(): void {
	try {
		window.sessionStorage.removeItem( SESSION_KEY );
	} catch {
		// Nothing to forget.
	}
}

/**
 * Makes the preview site for a request, from the fleet when it can, and remembers it for this tab.
 * The server installs the theme over SSH once the site is built, so it can become active a moment
 * after the site is ready.
 * Throws the server's error, which getTryThemeFailure() explains.
 * @param request What to try.
 * @returns The new site.
 */
export async function createTryThemeSite( request: TryThemeRequest ): Promise< TryThemeSite > {
	const stylesheet = await getTryThemeStylesheet( request.theme );
	const created = await createWowFunnelSite( {
		funnelSlug: PREVIEW_FUNNEL,
		funnelArgs: getTryThemeFunnelArgs( stylesheet, request.styleVariation ),
		fromWfm: true,
		// The theme is the point: no AI launchpad over it.
		aiLaunchpadEnabled: false,
	} );
	const site = { ...created, stylesheet };
	rememberTryThemeSite( request, site );
	return site;
}

/**
 * Waits for the theme to be installed and active on the site, which WordPress.com does after the
 * site itself is ready (about 5 seconds, plus job queue time), reading the preview's theme statuses
 * from GET wow-funnel/pending.
 *
 * Errors reading the statuses count as "not yet". Out of time, the caller should send the visitor
 * in anyway: the theme still switches once its install runs.
 * @param site    The preview site.
 * @param options How often and how many times to look.
 * @param options.intervalMs  Milliseconds between looks.
 * @param options.maxAttempts Looks before giving up.
 * @returns How the install ended.
 */
export async function waitForTryThemeInstall(
	site: TryThemeSite,
	{ intervalMs = 2000, maxAttempts = 45 }: { intervalMs?: number; maxAttempts?: number } = {}
): Promise< TryThemeInstall > {
	try {
		return await pollUntil< TryThemeInstall >(
			async () => {
				const pending = ( await wpcom.req.get( {
					path: '/wow-funnel/pending',
					apiNamespace: 'wpcom/v2',
				} ) ) as WowFunnelPending;
				const themes = pending.preview_sites?.find(
					( preview ) => Number( preview.blog_id ) === site.siteId
				)?.themes;
				const entry = themes?.find( ( { theme } ) => theme === site.stylesheet ) ?? themes?.[ 0 ];
				if ( entry?.status === 'failed' ) {
					return 'failed';
				}
				if ( entry?.status === 'installed' && entry.active ) {
					return 'active';
				}
				return undefined;
			},
			{ intervalMs, maxAttempts }
		);
	} catch {
		return 'timeout';
	}
}

/**
 * Fetches the preview site's current slug.
 */
export async function getTryThemeSiteSlug( site: TryThemeSite ): Promise< string > {
	const { URL: url } = ( await wpcom.req.get(
		{ path: `/sites/${ site.siteId }`, apiVersion: '1.1' },
		{ fields: 'URL' }
	) ) as { URL?: string };
	return ( url && urlToSlug( url ) ) || site.siteSlug;
}

/**
 * Why /sites/new refused to make the site, from its error.
 * @param error What createTryThemeSite() threw.
 * @returns The reason, as the step explains it.
 */
export function getTryThemeFailure( error: unknown ): TryThemeFailure {
	const code = getTryThemeErrorCode( error );
	const { message } = ( error ?? {} ) as { message?: string };
	switch ( code ) {
		case 'preview_site_limit_reached':
			// The server only refuses an unconfirmed account at its lower limit with this message.
			return /confirm your email/i.test( message ?? '' ) ? 'unverified_limit' : 'limit';
		case 'preview_site_rate_limited':
		case 'preview_site_busy':
			return 'rate_limited';
		case 'preview_site_blocked':
		// The server refused the theme it was asked to put on the preview.
		case 'invalid_preview_site_theme':
		case 'preview_site_theme_not_offered':
		case 'too_many_preview_site_themes':
		case 'invalid_preview_site_source':
		case 'invalid_funnel_args':
		// No anonymous previews here (yet): not proxied, not launched, or the app isn't set up.
		case 'rest_no_route':
		case 'preview_site_app_unavailable':
			return 'unavailable';
		default:
			return 'failed';
	}
}

/**
 * The server's error code: `error` from a v1.1 endpoint such as `/sites/new`, `code` from a wpcom/v2
 * one such as the anonymous preview endpoint (a WP REST error).
 * @param error What the request threw.
 * @returns The code, or null without one.
 */
export function getTryThemeErrorCode( error: unknown ): string | null {
	const { error: v1, code: v2 } = ( error ?? {} ) as { error?: unknown; code?: unknown };
	if ( typeof v1 === 'string' && v1 ) {
		return v1;
	}
	return typeof v2 === 'string' && v2 ? v2 : null;
}

/** The signup flow's `theme_type` for the tiers that don't go by their own slug. */
const SIGNUP_THEME_TYPES: Record< string, string > = {
	woocommerce: 'bundled',
	sensei: 'bundled',
	partner: 'marketplace',
	community: 'dot-org',
};

/**
 * Where to send a visitor who can't try the theme on a new site: today's way to start a site with
 * it, through signup, with the theme's tier as the showcase's Get started link gives it
 * (getThemeSignupUrl()): a premium theme is set up as one, and a paid one goes to its plan.
 * @param request What they wanted to try.
 * @param tier    The theme's tier slug (getTryThemeDetails()), when known.
 * @returns The signup URL for the theme.
 */
export function getTryThemeFallbackUrl( request: TryThemeRequest, tier?: string ): string {
	const query = new URLSearchParams( { ref: 'try-theme', theme: request.theme } );
	if ( tier ) {
		const themeType = SIGNUP_THEME_TYPES[ tier ] ?? tier;
		query.set( 'theme_type', themeType );
		query.set( 'intervalType', themeType === 'marketplace' ? 'monthly' : 'yearly' );
	}
	if ( request.styleVariation ) {
		query.set( 'style_variation', request.styleVariation );
	}
	if ( tier === 'premium' ) {
		query.set( 'premium', 'true' );
	}
	return `/start/with-theme?${ query }`;
}

function parseHttpsUrl( value: string | null | undefined ): URL | null {
	try {
		const url = new URL( value ?? '' );
		return url.protocol === 'https:' ? url : null;
	} catch {
		return null;
	}
}

/**
 * The share link as the step frames it, or null when it isn't one to frame: it must be https and on
 * the preview's own host, never wordpress.com or this page's origin, as the frame is given its own
 * origin's storage (`allow-same-origin`) and that is only safe for a site that isn't this one.
 * @param previewUrl The share link from the server.
 * @returns The link to frame.
 */
export function toFramablePreviewUrl( previewUrl: string | null | undefined ): string | null {
	const url = parseHttpsUrl( previewUrl );
	if ( ! url ) {
		return null;
	}
	const isWpcom = url.hostname === 'wordpress.com' || url.hostname.endsWith( '.wordpress.com' );
	const isThisPage = typeof window !== 'undefined' && url.origin === window.location.origin;
	return isWpcom || isThisPage ? null : url.href;
}

/** Where a preview is claimed: the only place Keep this site goes. */
const CLAIM_PATH = '/setup/claim-preview';

/**
 * The claim link as this Calypso should open it, or null when it isn't one to open. The server
 * builds it on wordpress.com; that opens on the host serving this page instead, so a local or
 * Calypso Live build claims through its own /setup/claim-preview. Only that path, on wordpress.com
 * over https, is taken: anything else, including a path a browser would read as another host
 * (`//host`, `/\\host`), is refused, so "Keep this site" never leads off WordPress.com.
 * @param claimUrl The claim link from the server.
 * @returns The local path to open.
 */
export function toLocalClaimUrl( claimUrl: string ): string | null {
	try {
		const url = new URL( claimUrl, 'https://wordpress.com' );
		if (
			url.protocol !== 'https:' ||
			url.hostname !== 'wordpress.com' ||
			url.pathname !== CLAIM_PATH
		) {
			return null;
		}
		return `${ url.pathname }${ url.search }${ url.hash }`;
	} catch {
		return null;
	}
}

/**
 * The anonymous create's reply as the step shows it, or null without a claim link to open. A share
 * link the step wouldn't frame (toFramablePreviewUrl()) is dropped.
 * @param reply     The create reply.
 * @param createdAt When it was made.
 * @returns The preview.
 */
export function toAnonymousTryThemePreview(
	reply: AnonymousPreviewReply,
	createdAt: number
): AnonymousTryThemePreview | null {
	const claimUrl = toLocalClaimUrl( reply.claim_url ?? '' );
	if ( ! reply.blog_id || ! claimUrl ) {
		return null;
	}
	return {
		blogId: Number( reply.blog_id ),
		siteUrl: reply.site_url ?? '',
		status: reply.status === 'ready' ? 'ready' : 'setting_up',
		previewUrl: toFramablePreviewUrl( reply.preview_url ),
		expiresAt: reply.expires_at || null,
		claimUrl,
		createdAt,
	};
}

/**
 * The anonymous preview this tab made for a request, if it made one and it hasn't expired: a reload
 * shows it again rather than making another.
 * @param request What to try.
 * @returns The preview, or null.
 */
export function getRememberedAnonymousTryThemePreview(
	request: TryThemeRequest
): AnonymousTryThemePreview | null {
	try {
		const stored = JSON.parse( window.sessionStorage.getItem( ANONYMOUS_SESSION_KEY ) ?? 'null' );
		if ( stored?.key === getRequestKey( request ) && stored.preview ) {
			const preview = stored.preview as AnonymousTryThemePreview;
			// An expired preview is gone from the server: make a new one.
			const expiresAt = preview.expiresAt ? Date.parse( preview.expiresAt ) : NaN;
			if ( ! Number.isNaN( expiresAt ) && expiresAt <= Date.now() ) {
				window.sessionStorage.removeItem( ANONYMOUS_SESSION_KEY );
				return null;
			}
			return preview;
		}
	} catch {
		// Unreadable or unavailable storage: make a new preview.
	}
	return null;
}

/**
 * Makes a preview of the theme for a visitor who isn't signed in, and remembers it for this tab.
 * WordPress.com limits these by IP address. Throws the server's error, which getTryThemeFailure()
 * explains.
 * @param request What to try.
 * @returns The preview.
 */
export async function createAnonymousTryThemeSite(
	request: TryThemeRequest
): Promise< AnonymousTryThemePreview > {
	const stylesheet = await getTryThemeStylesheet( request.theme );
	const anonId = getTracksAnonymousUserId();
	const reply = ( await wpcom.req.post(
		{ path: '/wow-funnel/preview-sites/anonymous', apiNamespace: 'wpcom/v2' },
		{
			themes: [ stylesheet ],
			...getStyleVariationArgs( request.styleVariation ),
			entry: TRY_THEME_ENTRY,
			// Links this visit to the account that keeps the preview.
			...( anonId ? { anon_id: anonId } : {} ),
		}
	) ) as AnonymousPreviewReply;
	const preview = toAnonymousTryThemePreview( reply, Date.now() );
	if ( ! preview ) {
		throw { error: 'invalid_preview_reply' };
	}
	try {
		window.sessionStorage.setItem(
			ANONYMOUS_SESSION_KEY,
			JSON.stringify( { key: getRequestKey( request ), preview } )
		);
	} catch {
		// Without storage a reload makes another preview, which the per-IP limits still bound.
	}
	return preview;
}
