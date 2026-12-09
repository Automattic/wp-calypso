import { describe, expect, test } from 'vitest';
import { pickAccountOffer, rankAccountOffers } from '../account-offer';

const NOW = Date.parse( '2026-12-09T12:00:00Z' );
const daysAgo = ( days: number ) => new Date( NOW - days * 86400000 ).toISOString();

interface Fake {
	slug: string;
	plan?: { expired?: boolean; is_free?: boolean; product_slug?: string };
	createdDaysAgo?: number;
	subscribers?: number;
	launched?: boolean;
	url?: string;
}

const site = ( {
	slug,
	plan,
	createdDaysAgo = 400,
	subscribers = 0,
	launched = true,
	url,
}: Fake ) =>
	( {
		slug,
		plan,
		URL: url ?? `https://${ slug }.wordpress.com`,
		options: { created_at: daysAgo( createdDaysAgo ) },
		subscribers_count: subscribers,
		launch_status: launched ? 'launched' : 'unlaunched',
		is_coming_soon: false,
		is_private: false,
		is_deleted: false,
		is_wpcom_staging_site: false,
	} ) as never;

const describe_ = ( s: { slug: string } ) => ( { name: s.slug, url: s.slug, planName: '' } );

describe( 'account offers', () => {
	test( 'promotes nothing when no site has a reason for one', () => {
		expect( pickAccountOffer( [], describe_, 'smart', NOW ) ).toBeNull();
		expect( pickAccountOffer( [], describe_, 'trial', NOW ) ).toBeNull();
	} );

	test( 'the trial goes to the newest free site', () => {
		const sites = [
			site( { slug: 'old', plan: { is_free: true }, createdDaysAgo: 200 } ),
			site( { slug: 'new', plan: { is_free: true }, createdDaysAgo: 2 } ),
		];
		const offer = pickAccountOffer( sites, describe_, 'trial', NOW );
		expect( offer?.offerId ).toBe( 'business-trial' );
		expect( offer?.site.name ).toBe( 'new' );
	} );

	test( 'trial mode has nothing to offer an account with no free site', () => {
		const sites = [ site( { slug: 'paid', plan: { product_slug: 'business-bundle' } } ) ];
		expect( pickAccountOffer( sites, describe_, 'trial', NOW ) ).toBeNull();
	} );

	test( 'smart mode puts a lapsed plan ahead of everything', () => {
		const sites = [
			site( { slug: 'new', plan: { is_free: true }, createdDaysAgo: 1 } ),
			site( { slug: 'lapsed', plan: { expired: true } } ),
		];
		const offer = pickAccountOffer( sites, describe_, 'smart', NOW );
		expect( offer?.offerId ).toBe( 'renew-plan' );
		expect( offer?.site.name ).toBe( 'lapsed' );
	} );

	test( 'smart mode prefers a free domain over the trial for an older, launched free site', () => {
		const sites = [
			site( { slug: 'steady', plan: { is_free: true }, createdDaysAgo: 300, subscribers: 30 } ),
		];
		expect( pickAccountOffer( sites, describe_, 'smart', NOW )?.offerId ).toBe( 'free-domain' );
	} );

	test( 'smart mode prefers the trial for a free site just started', () => {
		const sites = [ site( { slug: 'fresh', plan: { is_free: true }, createdDaysAgo: 1 } ) ];
		expect( pickAccountOffer( sites, describe_, 'smart', NOW )?.offerId ).toBe( 'business-trial' );
	} );

	test( 'explains each score, best first', () => {
		const ranked = rankAccountOffers(
			[ site( { slug: 'fresh', plan: { is_free: true }, createdDaysAgo: 1 } ) ],
			describe_,
			NOW
		);
		expect( ranked[ 0 ].why.length ).toBeGreaterThan( 0 );
		expect( ranked.map( ( o ) => o.score ) ).toEqual(
			[ ...ranked.map( ( o ) => o.score ) ].sort( ( a, b ) => b - a )
		);
	} );

	test( 'leaves out deleted and staging sites', () => {
		const gone = {
			...( site( { slug: 'gone', plan: { is_free: true } } ) as object ),
			is_deleted: true,
		} as never;
		expect( rankAccountOffers( [ gone ], describe_, NOW ) ).toEqual( [] );
	} );
} );
