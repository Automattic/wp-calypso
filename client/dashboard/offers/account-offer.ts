import type { BannerMode, OfferSite } from './types';
import type { Site } from '@automattic/api-core';

/** One offer worth showing, for one site, with how strongly and why. */
export interface AccountOffer {
	offerId: string;
	/** 0 to 1. Higher is a better fit for this site right now. */
	score: number;
	/** The signals behind the score, in words, so a person can check the pick. */
	why: string[];
	site: OfferSite;
}

type RankableSite = Pick<
	Site,
	| 'plan'
	| 'slug'
	| 'URL'
	| 'options'
	| 'subscribers_count'
	| 'launch_status'
	| 'is_coming_soon'
	| 'is_private'
	| 'is_deleted'
	| 'is_wpcom_staging_site'
>;

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_PLAN_SLUGS = [ 'business', 'ecommerce', 'pro-plan', 'wooexpress' ];

function hasCustomDomain( url: string ) {
	try {
		return ! new URL( url ).hostname.endsWith( '.wordpress.com' );
	} catch {
		return false;
	}
}

function isLaunched( site: RankableSite ) {
	return (
		! site.is_coming_soon &&
		! site.is_private &&
		( site.launch_status === 'launched' || site.launch_status === true )
	);
}

/**
 * Scores every offer that could suit each of the account's sites and returns them best first.
 *
 * PROTOTYPE: this is a transparent scoring function standing in for a model. The signals are the
 * ones a real model would take as features, and the weights are guesses, not fitted to conversion
 * data. Swap `rank` for a call to the real propensity service and keep the shape.
 */
export function rankAccountOffers< T extends RankableSite >(
	sites: T[],
	describe: ( site: T ) => OfferSite,
	now = Date.now()
): AccountOffer[] {
	const offers: AccountOffer[] = [];

	for ( const site of sites ) {
		if ( site.is_deleted || site.is_wpcom_staging_site ) {
			continue;
		}

		const created = site.options?.created_at ? Date.parse( site.options.created_at ) : NaN;
		const ageDays = Number.isNaN( created ) ? 365 : Math.max( 0, ( now - created ) / DAY_MS );
		// 1 for a site made today, about a third after three weeks, nothing after a few months.
		const freshness = Math.exp( -ageDays / 21 );
		const launched = isLaunched( site );
		const custom = hasCustomDomain( site.URL );
		const subscribers = Math.min( site.subscribers_count ?? 0, 50 ) / 50;
		const where = describe( site );
		const age = ageDays < 1 ? 'started today' : `started ${ Math.round( ageDays ) } days ago`;

		const add = ( offerId: string, score: number, why: string[] ) =>
			offers.push( {
				offerId,
				score: Math.min( 1, Math.round( score * 100 ) / 100 ),
				why,
				site: where,
			} );

		if ( site.plan?.expired ) {
			add( 'renew-plan', 0.9 + 0.05 * subscribers, [
				'plan has expired',
				...( subscribers ? [ 'has subscribers' ] : [] ),
			] );
			continue;
		}

		if ( site.plan?.is_free ) {
			add(
				'business-trial',
				0.35 + 0.35 * freshness + 0.1 * ( launched ? 1 : 0 ) + 0.05 * subscribers,
				[ 'on a free plan', age, ...( launched ? [ 'launched' ] : [ 'not launched yet' ] ) ]
			);
			if ( ! custom ) {
				add(
					'free-domain',
					0.28 + 0.25 * ( launched ? 1 : 0 ) + 0.1 * subscribers + 0.1 * freshness,
					[ 'free plan on a wordpress.com address', ...( launched ? [ 'launched' ] : [] ) ]
				);
			}
			continue;
		}

		const slug = site.plan?.product_slug ?? '';
		if ( ! TOP_PLAN_SLUGS.some( ( top ) => slug.includes( top ) ) ) {
			add( 'upgrade-business', 0.3 + 0.15 * subscribers, [ 'on a plan below Business' ] );
		}
		if ( custom ) {
			add( 'pro-email', 0.4 + 0.1 * subscribers, [
				'has its own domain, and no professional email',
			] );
		}
	}

	return offers.sort( ( a, b ) => b.score - a.score );
}

/**
 * The one offer for the Home banner. "trial" is always the free trial, for the newest free site.
 * "smart" is whatever ranks first across all of the account's sites. Null when there is none.
 */
export function pickAccountOffer< T extends RankableSite >(
	sites: T[],
	describe: ( site: T ) => OfferSite,
	mode: BannerMode,
	now = Date.now()
): AccountOffer | null {
	const ranked = rankAccountOffers( sites, describe, now );
	return (
		( mode === 'trial' ? ranked.find( ( o ) => o.offerId === 'business-trial' ) : ranked[ 0 ] ) ??
		null
	);
}
