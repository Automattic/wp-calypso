import { withThreeYearPlan, withTwoYearRegistration } from '../signup-defaults';

describe( 'withThreeYearPlan', () => {
	it.each( [
		[ 'personal', 'personal-bundle-3y' ],
		[ 'value_bundle', 'value_bundle-3y' ],
		[ 'business', 'business-bundle-3y' ],
		[ 'ecommerce,theme:ovation', 'ecommerce-bundle-3y,theme:ovation' ],
	] )( 'opens %s at three years', ( alias, expected ) => {
		expect( withThreeYearPlan( alias ) ).toBe( expected );
	} );

	it.each( [ 'personal-monthly', 'personal-2-years', 'personal-3-years', 'jetpack_personal' ] )(
		'leaves %s as it is',
		( alias ) => {
			expect( withThreeYearPlan( alias ) ).toBe( alias );
		}
	);

	it( 'leaves an address without a product alone', () => {
		expect( withThreeYearPlan( undefined ) ).toBeUndefined();
	} );
} );

describe( 'withTwoYearRegistration', () => {
	it( 'adds the domain for two years and keeps the rest', () => {
		const product = { product_slug: 'domain_reg', meta: 'example.com', extra: { privacy: true } };
		expect( withTwoYearRegistration( product ) ).toEqual( { ...product, volume: 2 } );
	} );
} );
