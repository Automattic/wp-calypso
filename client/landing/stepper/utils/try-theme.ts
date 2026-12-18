import {
	createAnonymousPreviewSite,
	createPreviewSiteGuestLink,
	fetchPreviewSiteOpenStatus,
} from '@automattic/api-core';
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
 * Signed in, the preview is made with /sites/new; signed out, without an account (see the flow's README).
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

function toHttpsUrl( value: unknown ): string | null {
	try {
		const url = new URL( typeof value === 'string' ? value : '' );
		return url.protocol === 'https:' ? url.href : null;
	} catch {
		return null;
	}
}

function getHttpStatus( error: unknown ): number | undefined {
	const { status, statusCode } = ( error ?? {} ) as { status?: number; statusCode?: number };
	return status ?? statusCode;
}

/** A preview made for a visitor who isn't signed in, and the https link that opens it. */
export type AnonymousTryThemeSite = { blogId: number; url: string };

/**
 * Makes a preview site with the theme for a visitor who isn't signed in.
 * Throws the server's error: isAnonymousTryThemeClosed() says when to sign the visitor in instead.
 * @param request What to try.
 * @returns The preview, opened by its share link, or by its claim link while it's set up.
 */
export async function createAnonymousTryThemeSite(
	request: TryThemeRequest
): Promise< AnonymousTryThemeSite > {
	const stylesheet = await getTryThemeStylesheet( request.theme );
	const anonId = getTracksAnonymousUserId();
	const reply = await createAnonymousPreviewSite( {
		themes: [ stylesheet ],
		entry: 'theme-showcase',
		...( anonId ? { anon_id: anonId } : {} ),
	} );
	const blogId = Number( reply?.blog_id );
	const url = toHttpsUrl( reply?.preview_url ) ?? toHttpsUrl( reply?.claim_url );
	if ( ! ( blogId > 0 ) || ! url ) {
		throw { error: 'invalid_preview_reply' };
	}
	return { blogId, url };
}

/** Which parts of an anonymous preview's setup are done, as its status reports them. */
export type AnonymousTryThemeSteps = Partial< Record< 'site' | 'theme', boolean > >;

/**
 * How waiting on an anonymous preview ended: `ready` once it can be opened, theme included;
 * `timeout` when it wasn't in time; `unknown` when its status isn't this browser's to read.
 */
export type AnonymousTryThemeWait = 'ready' | 'timeout' | 'unknown';

/**
 * Waits for an anonymous preview to be ready to open, theme included.
 * @param blogId  The preview.
 * @param options How to wait.
 * @param options.onSteps        Called with the setup's progress on every status read.
 * @param options.shouldContinue Checked before each read; the wait stops as `timeout` once false.
 * @param options.intervalMs     Milliseconds between reads.
 * @param options.maxAttempts    Reads before giving up.
 * @returns How the wait ended.
 */
export async function waitForAnonymousTryThemeReady(
	blogId: number,
	{
		onSteps,
		shouldContinue = () => true,
		intervalMs = 2000,
		maxAttempts = 45,
	}: {
		onSteps: ( steps: AnonymousTryThemeSteps ) => void;
		shouldContinue?: () => boolean;
		intervalMs?: number;
		maxAttempts?: number;
	}
): Promise< AnonymousTryThemeWait > {
	try {
		return await pollUntil< AnonymousTryThemeWait >(
			async () => {
				if ( ! shouldContinue() ) {
					return 'timeout';
				}
				let status;
				try {
					status = await fetchPreviewSiteOpenStatus( blogId );
				} catch ( error ) {
					// The server answers 404 too when the claim cookie doesn't unlock the preview.
					if ( [ 401, 403, 404 ].includes( getHttpStatus( error ) ?? 0 ) ) {
						return 'unknown';
					}
					throw error;
				}
				const steps: AnonymousTryThemeSteps = {};
				for ( const { key, done } of Array.isArray( status?.steps ) ? status.steps : [] ) {
					if ( key === 'site' || key === 'theme' ) {
						steps[ key ] = done === true;
					}
				}
				onSteps( steps );
				return status?.ready === true ? 'ready' : undefined;
			},
			{ intervalMs, maxAttempts }
		);
	} catch {
		return 'timeout';
	}
}

/**
 * A single-use link that opens a ready anonymous preview to this browser, which holds its claim
 * cookie.
 * @param blogId The preview.
 * @returns The https link, or null without one.
 */
export async function getAnonymousTryThemeGuestUrl( blogId: number ): Promise< string | null > {
	try {
		return toHttpsUrl( ( await createPreviewSiteGuestLink( blogId ) )?.guest_url );
	} catch {
		return null;
	}
}

/**
 * Whether WordPress.com won't make an anonymous preview right now: closed (404 `rest_no_route`),
 * over its limits (429) or without a site to give (503). The visitor can still make one signed in.
 * @param error What createAnonymousTryThemeSite() threw.
 * @returns Whether to have the visitor sign in instead.
 */
export function isAnonymousTryThemeClosed( error: unknown ): boolean {
	const status = getHttpStatus( error );
	return (
		( status === 404 && getTryThemeErrorCode( error ) === 'rest_no_route' ) ||
		status === 429 ||
		status === 503
	);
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
			return 'unavailable';
		default:
			return 'failed';
	}
}

/**
 * The server's error code: `error` from a v1.1 endpoint such as `/sites/new`, `code` from a wpcom/v2
 * one (a WP REST error).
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
