import { isWpError, type AnonymousPreviewSite } from '@automattic/api-core';

/** How long an unclaimed preview stays up. The server takes it down after this. */
export const PREVIEW_LIFETIME_DAYS = 30;

/**
 * A preview site made for someone who isn't signed in, as this flow shows it, with only the links
 * that are safe to open here.
 */
export type AnonymousPreview = {
	blogId: number;
	siteUrl: string;
	status: AnonymousPreviewSite[ 'status' ];
	/** The share link, which shows the unlaunched site to anyone who has it. Null while setting up. */
	previewUrl: string | null;
	/** When the preview is taken down unless someone claims it. Null while setting up. */
	expiresAt: string | null;
	/**
	 * Opens the claim flow. It holds no secret: the create reply set the claim secret in a cookie
	 * that only the claim request reads.
	 */
	claimUrl: string;
};

/**
 * Why a create was refused, in the terms the prompt step explains.
 *
 * - `rate_limited`: too many previews from this address for now.
 * - `unavailable`: the server doesn't serve anonymous previews (yet), or the app isn't set up.
 * - `failed`: anything else.
 */
export type AnonymousPreviewError = 'rate_limited' | 'unavailable' | 'failed';

export function getAnonymousPreviewErrorReason( error: unknown ): AnonymousPreviewError {
	if ( ! isWpError( error ) ) {
		return 'failed';
	}
	if ( error.statusCode === 429 || error.error === 'preview_site_rate_limited' ) {
		return 'rate_limited';
	}
	if ( error.error === 'rest_no_route' || error.error === 'preview_site_app_unavailable' ) {
		return 'unavailable';
	}
	return 'failed';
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
 * The URL as given when it is an https link, or null, so a reply can't put a script URL in a link
 * or frame.
 * @param value A URL from the server.
 */
export function toHttpsUrl( value: string | null | undefined ): string | null {
	return parseHttpsUrl( value )?.href ?? null;
}

/**
 * The claim link as this Calypso should open it, or null when it isn't a link to open.
 *
 * The server builds it on wordpress.com. A link to wordpress.com opens on the host serving this
 * page instead, so a local or Calypso Live build claims through its own `/setup/claim-preview`.
 * @param claimUrl The claim link from the server.
 */
export function toLocalClaimUrl( claimUrl: string ): string | null {
	if ( claimUrl.startsWith( '/' ) && ! claimUrl.startsWith( '//' ) ) {
		return claimUrl;
	}
	const url = parseHttpsUrl( claimUrl );
	if ( ! url ) {
		return null;
	}
	return url.hostname === 'wordpress.com'
		? `${ url.pathname }${ url.search }${ url.hash }`
		: url.href;
}

/**
 * The create reply as this flow shows it, or null when it has no claim link to open. A share link
 * that isn't https is dropped, so a reply can't put a script URL in a link or frame.
 * @param site The create reply.
 */
export function toAnonymousPreview( site: AnonymousPreviewSite ): AnonymousPreview | null {
	const claimUrl = toLocalClaimUrl( site.claim_url ?? '' );
	if ( ! site.blog_id || ! claimUrl ) {
		return null;
	}
	return {
		blogId: site.blog_id,
		siteUrl: site.site_url,
		status: site.status === 'ready' ? 'ready' : 'setting_up',
		previewUrl: toHttpsUrl( site.preview_url ),
		expiresAt: site.expires_at || null,
		claimUrl,
	};
}

/** The preview made in this tab, with the prompt it was made from. */
export type RememberedAnonymousPreview = { preview: AnonymousPreview; prompt: string };

const STORAGE_KEY = 'anonymous-preview';

/**
 * Kept for this tab only, so a reload still shows the preview but another tab doesn't.
 * @param remembered The preview to keep, or null to forget it.
 */
export function rememberAnonymousPreview( remembered: RememberedAnonymousPreview | null ): void {
	try {
		if ( remembered ) {
			window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( remembered ) );
		} else {
			window.sessionStorage.removeItem( STORAGE_KEY );
		}
	} catch {
		// Storage can be full or blocked; the preview step then sends the person back to start.
	}
}

export function getAnonymousPreview(): RememberedAnonymousPreview | null {
	try {
		const stored = window.sessionStorage.getItem( STORAGE_KEY );
		return stored ? ( JSON.parse( stored ) as RememberedAnonymousPreview ) : null;
	} catch {
		return null;
	}
}
