import { Visibility } from '@automattic/data-stores/src/site/types';
import { ONBOARDING_FLOW, createSite } from '@automattic/onboarding';
import { __ } from '@wordpress/i18n';
import wpcom from 'calypso/lib/wp';
import {
	clearWowFunnelSite,
	getRememberedWowFunnelSite,
	getWowFunnelKey,
	isSameWowFunnelRun,
	logWowFunnelEvent,
	rememberWowFunnelSite,
} from './wow-funnel';
import type { RememberedWowFunnelSite } from './wow-funnel';

/**
 * Creating a WoW funnel's site, kept apart from the rest of the funnel model on purpose.
 *
 * This is the only part of the funnel that needs `@automattic/onboarding` and the data-stores
 * site types, and those barrels reach all the way into the component library — so importing them
 * pulls i18n-calypso into every consumer. The hand-off side (readiness, destination, the
 * post-checkout step) needs none of that, and site-spec's tests fall over when it arrives.
 *
 * The seam is the same one the funnel already has: creating the site, versus deciding where the
 * customer goes once it is built.
 */
/**
 * In-flight background-creation promises, keyed by funnel slug. Lets the create-site step await the
 * same request the flow-entry side effect started, so we never create two sites for one funnel.
 */
const inFlight: Record< string, Promise< RememberedWowFunnelSite > | undefined > = {};

/**
 * Forget a funnel run completely, so the next entry builds a new site.
 *
 * Clearing sessionStorage alone is not enough: the in-flight cache holds the resolved promise for
 * the run's site, and startWowFunnelSite() consults it after the remembered-site check — so the
 * discarded site would be handed straight back.
 * @param funnelSlug The funnel slug.
 * @param funnelArgs Args from the entry URL.
 */
export function forgetWowFunnelRun(
	funnelSlug: string,
	funnelArgs: Record< string, string > = {}
): void {
	clearWowFunnelSite();
	inFlight[ getWowFunnelKey( funnelSlug, funnelArgs ) ] = undefined;
}

/**
 * The unpaid funnel site the customer already has in flight, as the server reports it.
 *
 * The funnel builds an Atomic site before anyone pays for it, so a customer who leaves before
 * checkout leaves one standing. The server allows exactly one at a time and refuses to build a
 * second, so this is what a funnel entry has to consult before it tries to start a run.
 */
export type PendingWowFunnelSite = {
	blogId: number;
	siteSlug: string;
	/** The run that built it, which is not necessarily the run being entered now. */
	funnelSlug: string;
	funnelArgs: Record< string, string >;
};

/**
 * Thrown when the server refuses to build a preview site because the customer already has as many
 * standing previews as their account allows, so a flow can say why.
 */
export class WowFunnelPreviewLimitError extends Error {
	constructor() {
		// Shown to the customer on the error step, so a sentence, translated.
		super( __( 'You’ve reached the limit of free preview sites on your account.' ) );
		this.name = 'WowFunnelPreviewLimitError';
	}
}

/**
 * Ask the server whether this customer already has an unpaid funnel site.
 *
 * The server drops its own pointer as it reads it, so an empty answer means the previous site is
 * genuinely gone — paid for, or reverted — not merely forgotten by this browser.
 * @returns The pending site, or null when the customer has none (and on any lookup failure, where
 *          treating it as absent lets /sites/new have the final say).
 */
export async function fetchPendingWowFunnelSite(): Promise< PendingWowFunnelSite | null > {
	try {
		const response = ( await wpcom.req.get( {
			path: '/wow-funnel/pending',
			apiNamespace: 'wpcom/v2',
		} ) ) as {
			pending?: boolean;
			blog_id?: number;
			site_slug?: string;
			funnel_slug?: string;
			funnel_args?: Record< string, string >;
		};

		if ( ! response?.pending || ! response.blog_id || ! response.site_slug ) {
			return null;
		}

		return {
			blogId: Number( response.blog_id ),
			siteSlug: String( response.site_slug ),
			funnelSlug: String( response.funnel_slug ?? '' ),
			funnelArgs: response.funnel_args ?? {},
		};
	} catch ( error ) {
		logWowFunnelEvent( 'pending_lookup_error', {
			error: error instanceof Error ? error.message : String( error ),
		} );
		return null;
	}
}

/**
 * Does the pending site's cart still hold what the customer picked before they left?
 *
 * This is the difference between the two ways of resuming: a cart with something in it means they
 * got as far as checkout and did not pay, so put them back there; an empty one means they never
 * chose a plan, so send them to pick one.
 * @param blogId The pending site's blog ID.
 * @returns True when the site's persisted cart has products in it.
 */
export async function wowFunnelSiteHasCartItems( blogId: number ): Promise< boolean > {
	try {
		const cart = ( await wpcom.req.get( `/me/shopping-cart/${ blogId }` ) ) as {
			products?: unknown[];
		};
		return Array.isArray( cart?.products ) && cart.products.length > 0;
	} catch ( error ) {
		// An unreadable cart is indistinguishable from an empty one here, and plans is the safe
		// place to land: the customer can still reach checkout from there.
		logWowFunnelEvent( 'cart_lookup_error', {
			blog_id: blogId,
			error: error instanceof Error ? error.message : String( error ),
		} );
		return false;
	}
}

/**
 * What came of asking the server to discard the pending site.
 *
 * - `discarded`: the teardown is queued and the customer is free to start a new run.
 * - `gone`: the site was no longer pending (paid for or reverted meanwhile), so there is nothing to
 *   discard and the customer is just as free.
 * - `rate_limited`: they have started over too often recently; they can only continue.
 * - `not_ready`: the site is seconds old and its build has not started, so there is nothing to tear
 *   down yet; trying again shortly works.
 * - `unavailable`: this server predates discarding.
 * - `failed`: anything else.
 */
export type DiscardPendingWowFunnelSiteResult =
	'discarded' | 'gone' | 'rate_limited' | 'not_ready' | 'unavailable' | 'failed';

/**
 * Discard the customer's unpaid funnel site, at their request, so they can start a different run.
 *
 * Only ever called from the customer's own choice: every discard tears down an Atomic site, so the
 * funnel never does this by itself, and the server rate-limits it.
 * @param blogId The pending site the customer was shown. The server refuses any other.
 * @returns What happened.
 */
export async function discardPendingWowFunnelSite(
	blogId: number
): Promise< DiscardPendingWowFunnelSiteResult > {
	try {
		await wpcom.req.post(
			{
				path: '/wow-funnel/pending/discard',
				apiNamespace: 'wpcom/v2',
			},
			{ blog_id: blogId }
		);
		logWowFunnelEvent( 'pending_discarded', { blog_id: blogId } );
		return 'discarded';
	} catch ( error ) {
		const { error: code, statusCode } = ( error ?? {} ) as { error?: string; statusCode?: number };
		logWowFunnelEvent( 'pending_discard_error', {
			blog_id: blogId,
			code: code ?? null,
			status: statusCode ?? null,
		} );

		switch ( code ) {
			case 'wow_funnel_discard_not_pending':
				return 'gone';
			case 'wow_funnel_discard_rate_limited':
				return 'rate_limited';
			case 'wow_funnel_discard_not_ready':
				return 'not_ready';
			case 'rest_no_route':
				return 'unavailable';
			default:
				return 'failed';
		}
	}
}

/**
 * Take the pending site over as this run's site.
 *
 * Only for the run that built it (see isSameWowFunnelRun): a different run is asked to continue
 * that one or discard it, never handed the site. Remembered under the run being entered, so
 * create-site consumes this site rather than asking for one the server will refuse.
 * @param pending    The pending site.
 * @param funnelSlug The slug of the run being entered.
 * @param funnelArgs Args of the run being entered.
 * @returns The remembered site, or null when sessionStorage would not hold it — in which case
 *          nothing must be built on the assumption that a later page load will remember this.
 */
export function adoptWowFunnelSite(
	pending: PendingWowFunnelSite,
	funnelSlug: string,
	funnelArgs: Record< string, string > = {}
): RememberedWowFunnelSite | null {
	const site: RememberedWowFunnelSite = {
		funnelSlug,
		funnelKey: getWowFunnelKey( funnelSlug, funnelArgs ),
		blogId: pending.blogId,
		siteSlug: pending.siteSlug,
	};

	return rememberWowFunnelSite( site ) ? site : null;
}

/**
 * Create a funnel's Simple site, which the server fast-provisions to Atomic. Unlike
 * startWowFunnelSite(), nothing is remembered or adopted, so every call asks for a new site and a
 * refusal is the caller's to handle.
 */
export async function createWowFunnelSite( {
	funnelSlug,
	funnelArgs,
	siteTitle,
	fromWfm,
	// A run that imports an existing site, such as a blueprint, keeps the regular landing.
	aiLaunchpadEnabled = funnelSlug !== 'blueprint',
}: {
	funnelSlug: string;
	funnelArgs?: Record< string, string | string[] >;
	siteTitle?: string;
	fromWfm?: boolean;
	aiLaunchpadEnabled?: boolean;
} ): Promise< { siteId: number; siteSlug: string } > {
	try {
		const site = await createSite(
			ONBOARDING_FLOW,
			'', // themeSlugWithRepo — default theme.
			Visibility.PublicNotIndexed, // coming soon.
			siteTitle ?? '',
			'#113AF5', // accent — backend requires a value.
			false, // useThemeHeadstart.
			null, // partnerBundle.
			undefined, // storedSiteUrl — empty so the server generates an arbitrary subdomain.
			undefined, // domainItem.
			undefined, // sourceSlug.
			undefined, // siteIntent.
			undefined, // siteGoals.
			null, // gardenName.
			null, // gardenPartnerName.
			undefined, // specId.
			undefined, // ref.
			undefined, // provisionTarget.
			aiLaunchpadEnabled,
			funnelSlug,
			funnelArgs,
			fromWfm
		);
		// /sites/new returns the blog ID as a string.
		const siteId = Number( site?.siteId );
		if ( ! site || ! ( siteId > 0 ) ) {
			throw new Error( 'Failed to create WoW funnel site' );
		}
		return { siteId, siteSlug: site.siteSlug };
	} catch ( error ) {
		// Callers show their own message, so this is where the server's reason is kept: the preview
		// limit, the rate limit, or a failure.
		const { error: code, statusCode } = ( error ?? {} ) as { error?: string; statusCode?: number };
		logWowFunnelEvent( 'create_site_error', {
			funnel: funnelSlug,
			source: funnelArgs?.source,
			code,
			status: statusCode,
			error: error instanceof Error ? error.message : String( error ),
		} );
		throw error;
	}
}

/**
 * Create the funnel's site, or take over the one the throttle refused to duplicate.
 *
 * /sites/new allows one unpaid funnel site per customer, so a create can legitimately fail
 * because the customer already has one — a second tab, or a session whose memory of the run was
 * lost. Failing the flow there would strand them; adopting the site the server is holding is what
 * they were going to get anyway.
 * @param options            Options.
 * @param options.funnelSlug The funnel slug.
 * @param options.funnelArgs Args from the entry URL.
 * @param options.siteTitle  Optional site title.
 * @param options.fromWfm    CTA opt-in to claim a pre-provisioned site from the WoW fleet.
 * @returns The created or adopted site.
 */
async function createSiteOrAdoptPending( {
	funnelSlug,
	funnelArgs,
	siteTitle,
	fromWfm,
}: {
	funnelSlug: string;
	funnelArgs?: Record< string, string >;
	siteTitle?: string;
	fromWfm?: boolean;
} ): Promise< { siteId: number; siteSlug: string } > {
	let creationError: unknown;
	let site;

	try {
		site = await createWowFunnelSite( { funnelSlug, funnelArgs, siteTitle, fromWfm } );
	} catch ( error ) {
		creationError = error;
	}

	if ( site ) {
		return site;
	}

	// The preview funnel counts its own standing sites and never uses the pending site below.
	if ( ( creationError as { error?: string } )?.error === 'preview_site_limit_reached' ) {
		logWowFunnelEvent( 'start_site_preview_limit', { funnel: funnelSlug } );
		throw new WowFunnelPreviewLimitError();
	}

	const pending = await fetchPendingWowFunnelSite();

	// Only the run that built the site may take it over. A different run would carry on over a site
	// built for something else, and its own follow-up would never run. Flow entry catches this case
	// and asks the customer (see resumeWowFunnelRun); reaching it here means a site from another
	// run appeared mid-flow, from a second tab.
	if ( pending && ! isSameWowFunnelRun( pending, funnelSlug, funnelArgs ) ) {
		logWowFunnelEvent( 'start_site_pending_mismatch', {
			funnel: funnelSlug,
			blog_id: pending.blogId,
			pending_funnel: pending.funnelSlug,
		} );
		// Shown to the customer on the error step, so a sentence, translated.
		throw new Error( __( 'You already have an unfinished site from another setup.' ) );
	}

	if ( pending ) {
		logWowFunnelEvent( 'start_site_adopted_pending', {
			funnel: funnelSlug,
			blog_id: pending.blogId,
			pending_funnel: pending.funnelSlug,
		} );
		return { siteId: pending.blogId, siteSlug: pending.siteSlug };
	}

	throw creationError instanceof Error
		? creationError
		: new Error( 'Failed to create WoW funnel site' );
}

/**
 * Create the funnel's Simple site (which the server immediately fast-provisions to Atomic), once.
 *
 * Single-flight: concurrent callers for the same funnel share one request, and a site already
 * remembered from this session is returned without a second create. The server generates an
 * arbitrary subdomain (empty blog_name + find_available_url on the onboarding flow), so no
 * siteUrl/title is needed here.
 */
export function startWowFunnelSite( {
	funnelSlug,
	funnelArgs,
	siteTitle,
	fromWfm,
}: {
	funnelSlug: string;
	funnelArgs?: Record< string, string >;
	siteTitle?: string;
	/** CTA opt-in to claim a pre-provisioned site from the WoW fleet — see getWowFunnelFromWfm(). */
	fromWfm?: boolean;
} ): Promise< RememberedWowFunnelSite > {
	const funnelKey = getWowFunnelKey( funnelSlug, funnelArgs );

	const remembered = getRememberedWowFunnelSite( funnelSlug, funnelArgs );
	if ( remembered ) {
		return Promise.resolve( remembered );
	}

	const existing = inFlight[ funnelKey ];
	if ( existing ) {
		return existing;
	}

	const request = ( async () => {
		logWowFunnelEvent( 'start_site_creation', { funnel: funnelSlug } );

		const site = await createSiteOrAdoptPending( { funnelSlug, funnelArgs, siteTitle, fromWfm } );

		const result: RememberedWowFunnelSite = {
			funnelSlug,
			funnelKey,
			blogId: site.siteId,
			siteSlug: site.siteSlug,
		};
		rememberWowFunnelSite( result );
		logWowFunnelEvent( 'start_site_created', {
			funnel: funnelSlug,
			blog_id: result.blogId,
			site_slug: result.siteSlug,
		} );
		return result;
	} )();

	inFlight[ funnelKey ] = request;
	request.catch( ( error ) => {
		logWowFunnelEvent( 'start_site_error', {
			funnel: funnelSlug,
			error: error instanceof Error ? error.message : String( error ),
		} );
		// Clear so a later attempt (e.g. the create-site fallback) can retry.
		inFlight[ funnelKey ] = undefined;
	} );

	return request;
}
