import { getCreditsAdded, getCreditsAddedNotice, getTopUpCreditsPurchased } from '../credits-added';

describe( 'getCreditsAdded', () => {
	it( 'is the rise in top-up credits bought', () => {
		expect( getCreditsAdded( 100_000, 200_000 ) ).toBe( 100_000 );
	} );

	it.each( [
		[ 'the first balance', undefined, 100_000 ],
		[ 'an unreadable total', 100_000, undefined ],
		[ 'no change', 100_000, 100_000 ],
		[ 'a drop, as after a refund', 200_000, 100_000 ],
	] )( 'is undefined for %s', ( _, previous, purchased ) => {
		expect( getCreditsAdded( previous, purchased ) ).toBeUndefined();
	} );
} );

describe( 'getTopUpCreditsPurchased', () => {
	const SITE_ID = 123;
	/** A Business site with 0 plan credits and 25,000 of 100,000 top-up credits left. */
	const balance = ( overrides: Record< string, unknown > = {} ) => ( {
		schema_version: 1,
		policy_id: 'wpcom-site-plan-period-v1',
		cost_version: 'provider-cost-v1',
		accounting_mode: 'provider_cost',
		reason: 'wpcom_site_plan',
		eligible: true,
		preview: true,
		enforcement: 'site_allowance',
		blog_id: SITE_ID,
		plan_tier: 'business',
		credits_limit: 100_000,
		credits_used: 100_000,
		credits_remaining: 0,
		credits_available: 25_000,
		exhausted: false,
		blocked: false,
		resets_at: '2026-11-01T00:00:00Z',
		top_up_credits_purchased: 100_000,
		top_up_credits_used: 75_000,
		top_up_credits_remaining: 25_000,
		...overrides,
	} );

	it( 'reads the total from a balance the parser accepts', () => {
		expect( getTopUpCreditsPurchased( balance(), SITE_ID ) ).toBe( 100_000 );
	} );

	it.each( [
		[ 'no balance', null ],
		[ 'another site’s balance', balance( { blog_id: 456 } ) ],
		[ 'no total', balance( { top_up_credits_purchased: null } ) ],
		[ 'a fraction', balance( { top_up_credits_purchased: 1.5 } ) ],
		[ 'a negative total', balance( { top_up_credits_purchased: -1 } ) ],
		[ 'an unsafe integer', balance( { top_up_credits_purchased: Number.MAX_SAFE_INTEGER + 2 } ) ],
		[ 'top-ups that don’t add up', balance( { top_up_credits_remaining: 30_000 } ) ],
	] )( 'is undefined for %s', ( _, snapshot ) => {
		expect( getTopUpCreditsPurchased( snapshot, SITE_ID ) ).toBeUndefined();
	} );
} );

describe( 'getCreditsAddedNotice', () => {
	it( 'says how many credits were added, with an optional action', () => {
		const action = { label: 'Continue', onClick: () => {} };
		expect( getCreditsAddedNotice( 1 ) ).toEqual( {
			message: '1 credit added',
			status: 'success',
			action: undefined,
		} );
		expect( getCreditsAddedNotice( 100_000, action ) ).toEqual( {
			message: '100,000 credits added',
			status: 'success',
			action,
		} );
	} );
} );
