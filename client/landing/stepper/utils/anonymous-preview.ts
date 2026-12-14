import wpcom from 'calypso/lib/wp';

/**
 * A preview site made for someone who isn't signed in, held by the landing page app's machine
 * owner until they claim it. The same reply comes from the MCP create tool.
 */
export type AnonymousPreview = {
	blogId: number;
	siteUrl: string;
	status: 'ready' | 'setting_up';
	/** The share link, which shows the unlaunched site to anyone who has it. Null while setting up. */
	previewUrl: string | null;
	/** When the preview is taken down unless someone claims it. Null while setting up. */
	expiresAt: string | null;
	/** Opens the claim flow. Its fragment holds the claim secret, so it never leaves this tab's memory. */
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

export class AnonymousPreviewRequestError extends Error {
	constructor( readonly reason: AnonymousPreviewError ) {
		super( reason );
	}
}

type AnonymousPreviewResponse = {
	blog_id?: number;
	site_url?: string;
	status?: string;
	preview_url?: string | null;
	expires_at?: string | null;
	claim_url?: string;
};

/**
 * The claim link as this Calypso should open it.
 *
 * The server builds it on wordpress.com. A link to wordpress.com opens on the host serving this
 * page instead, so a local or Calypso Live build claims through its own `/setup/claim-preview`.
 * @param claimUrl The claim link from the server.
 */
export function toLocalClaimUrl( claimUrl: string ): string {
	try {
		const url = new URL( claimUrl );
		if ( url.hostname === 'wordpress.com' ) {
			return `${ url.pathname }${ url.search }${ url.hash }`;
		}
	} catch {
		// Not an absolute URL: it's already a path on this host.
	}
	return claimUrl;
}

/**
 * Ask WordPress.com for a blank preview site, titled from the prompt. No account needed.
 * @param prompt What the person wants the site to be.
 * @returns The new preview.
 * @throws {AnonymousPreviewRequestError} When the server refuses or the reply is incomplete.
 */
export async function createAnonymousPreview( prompt: string ): Promise< AnonymousPreview > {
	let response: AnonymousPreviewResponse;
	try {
		response = ( await wpcom.req.post(
			{
				path: '/wow-funnel/preview-sites/anonymous',
				apiNamespace: 'wpcom/v2',
			},
			{ prompt }
		) ) as AnonymousPreviewResponse;
	} catch ( error ) {
		const { error: code, statusCode } = ( error ?? {} ) as { error?: string; statusCode?: number };
		if ( statusCode === 429 || code === 'preview_site_rate_limited' ) {
			throw new AnonymousPreviewRequestError( 'rate_limited' );
		}
		if ( code === 'rest_no_route' || code === 'preview_site_app_unavailable' ) {
			throw new AnonymousPreviewRequestError( 'unavailable' );
		}
		throw new AnonymousPreviewRequestError( 'failed' );
	}

	if ( ! response?.blog_id || ! response.claim_url ) {
		throw new AnonymousPreviewRequestError( 'failed' );
	}

	return {
		blogId: Number( response.blog_id ),
		siteUrl: String( response.site_url ?? '' ),
		status: response.status === 'ready' ? 'ready' : 'setting_up',
		previewUrl: response.preview_url ? String( response.preview_url ) : null,
		expiresAt: response.expires_at ? String( response.expires_at ) : null,
		claimUrl: toLocalClaimUrl( String( response.claim_url ) ),
	};
}

/**
 * The prompt a person copies into their own AI assistant to make a preview there. Its text lives
 * on the server, beside the anonymous MCP endpoint it names.
 * @returns The prompt, or null when the server has none to offer.
 */
export async function fetchAgentPrompt(): Promise< string | null > {
	try {
		const response = ( await wpcom.req.get( {
			path: '/wow-funnel/preview-sites/anonymous/agent-prompt',
			apiNamespace: 'wpcom/v2',
		} ) ) as { prompt?: string };
		return response?.prompt?.trim() ? response.prompt : null;
	} catch {
		return null;
	}
}

/** The preview made in this tab, with the prompt it was made from. */
export type RememberedAnonymousPreview = { preview: AnonymousPreview; prompt: string };

/**
 * Kept in memory only, never in storage or the URL, because the claim link holds the claim
 * secret: reloading the page forgets it.
 */
let current: RememberedAnonymousPreview | null = null;

export function rememberAnonymousPreview( remembered: RememberedAnonymousPreview | null ): void {
	current = remembered;
}

export function getAnonymousPreview(): RememberedAnonymousPreview | null {
	return current;
}
