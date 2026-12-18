import { getWpcomPlanCopy } from '../utils/wpcom-plans';
import type { AgencyProduct } from '@automattic/api-core';

const plan = ( slug: string, name = 'WordPress.com Plan' ): AgencyProduct => ( {
	name,
	slug,
	product_id: 1,
	currency: 'USD',
	family_slug: 'wpcom-hosting',
} );

describe( 'getWpcomPlanCopy', () => {
	test.each( [
		[ 'wpcom-hosting-personal', 'Personal' ],
		[ 'wpcom-hosting-premium', 'Premium' ],
		[ 'wpcom-hosting-business', 'Business' ],
	] )( 'gives %s its tile label, description and features', ( slug, label ) => {
		const copy = getWpcomPlanCopy( plan( slug ) );
		expect( copy.label ).toBe( label );
		expect( copy.description ).toBeTruthy();
		expect( copy.features ).toHaveLength( 6 );
	} );

	test( 'falls back to the product name for a plan without copy', () => {
		expect(
			getWpcomPlanCopy( plan( 'wpcom-hosting-commerce', 'WordPress.com Commerce' ) )
		).toEqual( { label: 'WordPress.com Commerce', features: [] } );
	} );
} );
