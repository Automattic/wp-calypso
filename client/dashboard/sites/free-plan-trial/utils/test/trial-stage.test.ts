import { getFreePlanTrialStage } from '../trial-stage';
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
