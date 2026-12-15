import { getDomainYears, withRegistrationYears, withSignupMarker } from '../signup-defaults';
import { getSignupProductAlias } from '../signup-plans';

describe( 'getSignupProductAlias', () => {
	it.each( [
		[ 'personal', 'personal-bundle-3y' ],
		[ 'value_bundle', 'value_bundle-3y' ],
		[ 'business', 'business-bundle-3y' ],
		[ 'ecommerce,theme:ovation', 'ecommerce-bundle-3y,theme:ovation' ],
	] )( 'opens %s at three years', ( alias, expected ) => {
		expect( getSignupProductAlias( alias ) ).toBe( expected );
	} );

	it.each( [
		[ 'personal-2y', 'personal-bundle-2y' ],
		[ 'premium-2y', 'value_bundle-2y' ],
		[ 'premium-3y', 'value_bundle-3y' ],
		[ 'ecommerce-2y,theme:ovation', 'ecommerce-bundle-2y,theme:ovation' ],
	] )( 'reads the short name %s', ( alias, expected ) => {
		expect( getSignupProductAlias( alias ) ).toBe( expected );
	} );

	it.each( [
		'personal-bundle-2y',
		'personal-monthly',
		'personal-2-years',
		'personal-3-years',
		'jetpack_personal',
	] )( 'leaves %s as it is', ( alias ) => {
		expect( getSignupProductAlias( alias ) ).toBe( alias );
	} );

	it( 'leaves an address without a product alone', () => {
		expect( getSignupProductAlias( undefined ) ).toBeUndefined();
	} );
} );

describe( 'getDomainYears', () => {
	it.each( [
		[ 36, 3 ],
		[ '36', 3 ],
		[ 24, 2 ],
		[ 12, 2 ],
		[ 1, 2 ],
		[ undefined, 2 ],
	] )( 'for a plan of %s months is %s', ( months, years ) => {
		expect( getDomainYears( months ) ).toBe( years );
	} );
} );

describe( 'withRegistrationYears', () => {
	it( 'adds the domain for that many years and keeps the rest', () => {
		const product = { product_slug: 'domain_reg', meta: 'example.com', extra: { privacy: true } };
		expect( withRegistrationYears( product, 3 ) ).toEqual( { ...product, volume: 3 } );
	} );
} );

describe( 'withSignupMarker', () => {
	it( 'marks the domain as the plan is marked and keeps the rest', () => {
		const product = { product_slug: 'domain_reg', meta: 'example.com', extra: { privacy: true } };
		expect( withSignupMarker( product ) ).toEqual( {
			...product,
			extra: { privacy: true, sitelessCheckoutType: 'unified', isUnifiedSitelessCheckout: true },
		} );
	} );
} );
