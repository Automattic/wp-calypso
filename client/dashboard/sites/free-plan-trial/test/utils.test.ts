import { getFreePlanTrialStage, getFreePlanTrialUrl, isEligibleForFreePlanTrial } from '../utils';
import type { Purchase } from '@automattic/api-core';

function purchaseEndingIn( days: number, overrides: Partial< Purchase > = {} ): Purchase {
	return {
		expiry_date: new Date( Date.now() + days * 86400000 ).toISOString(),
		is_auto_renew_enabled: true,
		is_past_expiry_date: false,
		...overrides,
	} as Purchase;
}

describe( 'getFreePlanTrialStage', () => {
	test( 'warns in the last three days of a trial that will renew', () => {
		expect( getFreePlanTrialStage( purchaseEndingIn( 10 ) ) ).toBe( 'started' );
		expect( getFreePlanTrialStage( purchaseEndingIn( 3 ) ) ).toBe( 'ending-soon' );
	} );

	test( 'leaves a cancelled or lapsed trial to the plan-expiry notice', () => {
		expect(
			getFreePlanTrialStage( purchaseEndingIn( 10, { is_auto_renew_enabled: false } ) )
		).toBeNull();
		expect(
			getFreePlanTrialStage( purchaseEndingIn( -1, { is_past_expiry_date: true } ) )
		).toBeNull();
	} );
} );

describe( 'isEligibleForFreePlanTrial', () => {
	const now = Date.parse( '2027-01-31T00:00:00Z' );
	const input = {
		isFreePlan: true,
		canManageSite: true,
		isA4ADevSite: false,
		isStagingSite: false,
		hadTrial: false,
		accountCreatedAt: '2027-01-02T00:00:00Z',
	};

	test( 'offers the trial to a new account managing a Free plan site', () => {
		expect( isEligibleForFreePlanTrial( input, now ) ).toBe( true );
		expect(
			isEligibleForFreePlanTrial( { ...input, accountCreatedAt: '2026-12-31T00:00:00Z' }, now )
		).toBe( false );
		expect( isEligibleForFreePlanTrial( { ...input, hadTrial: undefined }, now ) ).toBe( false );
	} );
} );

describe( 'getFreePlanTrialUrl', () => {
	test( 'opens the plans step and comes back to the page that offered the trial', () => {
		const url = new URL(
			getFreePlanTrialUrl( {
				siteSlug: 'example.wordpress.com',
				surface: 'overview',
				returnTo: '/sites/example.wordpress.com',
			} ),
			'https://wordpress.com'
		);

		expect( url.pathname ).toBe( '/setup/plan-upgrade' );
		expect( Object.fromEntries( url.searchParams ) ).toMatchObject( {
			siteSlug: 'example.wordpress.com',
			hide_free_plan: '1',
			hide_enterprise_plan: '1',
			source: 'free-plan-trial-overview',
			cancel_to: '/sites/example.wordpress.com',
			redirect_to: '/sites/example.wordpress.com',
		} );
	} );
} );
