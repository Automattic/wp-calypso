import { describe, expect, test } from 'vitest';
import { getOffer } from '../data';
import { getSiteOffers } from '../site-offers';

const siteOnPlan = ( product_slug: string, is_free = false, expired = false ) =>
	( { plan: { product_slug, is_free, expired } } ) as Parameters< typeof getSiteOffers >[ 0 ];

describe( 'site offers', () => {
	test( 'a free site is shown the free trial', () => {
		const offers = getSiteOffers( siteOnPlan( 'free_plan', true ) );
		expect( offers.audience ).toBe( 'free' );
		expect( offers.featuredOfferId ).toBe( 'business-trial' );
	} );

	test( 'a site with no plan counts as free', () => {
		expect( getSiteOffers( { plan: undefined } ).audience ).toBe( 'free' );
	} );

	test( 'a paid site is shown upgrades and add-ons, not the trial', () => {
		const offers = getSiteOffers( siteOnPlan( 'personal-bundle' ) );
		const ids = offers.groups.flatMap( ( group ) => group.offerIds );
		expect( offers.audience ).toBe( 'paid' );
		expect( offers.featuredOfferId ).toBe( 'upgrade-business' );
		expect( ids ).toContain( 'pro-email' );
		expect( ids ).not.toContain( 'business-trial' );
	} );

	test( 'a site already on a top plan is not offered an upgrade', () => {
		const offers = getSiteOffers( siteOnPlan( 'business-bundle' ) );
		const ids = offers.groups.flatMap( ( group ) => group.offerIds );
		expect( ids ).not.toContain( 'upgrade-business' );
		expect( ids ).toContain( 'extra-storage' );
	} );

	test( 'a site whose plan has expired is offered a renewal, or an upgrade instead', () => {
		const offers = getSiteOffers( siteOnPlan( 'personal-bundle', false, true ) );
		const ids = offers.groups.flatMap( ( group ) => group.offerIds );
		expect( offers.audience ).toBe( 'expired' );
		expect( offers.featuredOfferId ).toBe( 'renew-plan' );
		expect( ids ).toContain( 'upgrade-business' );
		expect( ids ).not.toContain( 'business-trial' );
	} );

	test( 'a trial site is shown how to keep what it is trying', () => {
		expect( getSiteOffers( siteOnPlan( 'business-trial-bundle' ) ).audience ).toBe( 'trial' );
	} );

	test( 'every offer it picks exists, with none listed twice', () => {
		for ( const slug of [
			'free_plan',
			'personal-bundle',
			'business-bundle',
			'business-trial',
			'expired',
		] ) {
			const ids = getSiteOffers(
				siteOnPlan( slug, slug === 'free_plan', slug === 'expired' )
			).groups.flatMap( ( group ) => group.offerIds );
			expect( new Set( ids ).size ).toBe( ids.length );
			ids.forEach( ( id ) => expect( getOffer( id ).id ).toBe( id ) );
		}
	} );
} );
