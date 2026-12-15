import { isEligibleForFreePlanTrial } from '../eligibility';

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
