import { getSignupPlan } from '../signup-plans';

describe( 'getSignupPlan', () => {
	it.each( [
		[ 'personal-2y', 'personal-bundle-2y' ],
		[ 'premium-2y', 'value_bundle-2y' ],
		[ 'premium-3y', 'value_bundle-3y' ],
		[ 'ecommerce-2y', 'ecommerce-bundle-2y' ],
	] )( 'opens %s as %s', ( alias, expected ) => {
		expect( getSignupPlan( alias )?.product ).toBe( expected );
	} );
	it.each( [
		// One year, picked on purpose: the pricing page opens at three.
		'personal',
		'premium',
		'value_bundle',
		'business-bundle',
		'ecommerce',
		'personal-bundle-2y',
		'personal-monthly',
		'personal-2-years',
		'personal-3-years',
		'value_bundle_monthly',
	] )( 'preserves %s', ( alias ) => {
		expect( getSignupPlan( alias )?.product ).toBe( alias );
	} );
	it.each( [ undefined, 'jetpack_personal', 'ecommerce,theme:ovation' ] )(
		'rejects %s',
		( alias ) => {
			expect( getSignupPlan( alias ) ).toBeUndefined();
		}
	);
} );
