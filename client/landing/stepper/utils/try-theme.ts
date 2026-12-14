import wpcom from 'calypso/lib/wp';
import { createWowFunnelSite } from './wow-funnel-site';

/**
 * "Try this theme": a new preview site with a WordPress.com theme active, made from the theme
 * showcase (see client/my-sites/themes/theme-options.js) so the visitor can look around a site of
 * their own on the theme before buying anything.
 *
 * A preview site is an unpaid, Coming Soon Atomic site in the `preview` WoW funnel, built blank on
 * the theme the funnel args name. The server takes a ready-made site from the fleet when it can,
 * and switches it to the theme.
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
};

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
	try {
		const { stylesheet } = ( await wpcom.req.get( `/themes/${ encodeURIComponent( theme ) }`, {
			apiVersion: '1.2',
		} ) ) as { stylesheet?: string };
		if ( stylesheet && WPCOM_STYLESHEET.test( stylesheet ) ) {
			return stylesheet;
		}
	} catch {
		// Fall through: the server says if the theme isn't one it can use.
	}
	return `pub/${ theme }`;
}

/**
 * The preview funnel's args: a blank preview, switched to the first of `themes` once it's built.
 *
 * The style variation is not sent: the server doesn't take one. It stays on the request for
 * Tracks.
 * @param stylesheet The theme's stylesheet (getTryThemeStylesheet()).
 * @returns Args for /sites/new's `wow_funnel_args`.
 */
export function getTryThemeFunnelArgs( stylesheet: string ): Record< string, string | string[] > {
	return { source: 'blank', themes: [ stylesheet ] };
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
			return { siteId: Number( stored.siteId ), siteSlug: stored.siteSlug };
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
	const site = await createWowFunnelSite( {
		funnelSlug: PREVIEW_FUNNEL,
		funnelArgs: getTryThemeFunnelArgs( await getTryThemeStylesheet( request.theme ) ),
		fromWfm: true,
		// The theme is the point: no AI launchpad over it.
		aiLaunchpadEnabled: false,
	} );
	rememberTryThemeSite( request, site );
	return site;
}

/**
 * Why /sites/new refused to make the site, from its error.
 * @param error What createTryThemeSite() threw.
 * @returns The reason, as the step explains it.
 */
export function getTryThemeFailure( error: unknown ): TryThemeFailure {
	const { error: code, message } = ( error ?? {} ) as { error?: string; message?: string };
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
		case 'too_many_preview_site_themes':
		case 'invalid_preview_site_source':
		case 'invalid_funnel_args':
			return 'unavailable';
		default:
			return 'failed';
	}
}

/**
 * Where to send a visitor who can't try the theme on a new site: today's way to start a site with
 * it, through signup.
 * @param request What they wanted to try.
 * @returns The signup URL for the theme.
 */
export function getTryThemeFallbackUrl( request: TryThemeRequest ): string {
	const query = new URLSearchParams( { ref: 'try-theme', theme: request.theme } );
	if ( request.styleVariation ) {
		query.set( 'style_variation', request.styleVariation );
	}
	return `/start/with-theme?${ query }`;
}
