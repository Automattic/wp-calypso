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
	test( 'falls back to the product name for a plan without copy', () => {
		expect(
			getWpcomPlanCopy( plan( 'wpcom-hosting-commerce', 'WordPress.com Commerce' ) )
		).toEqual( { label: 'WordPress.com Commerce', features: [] } );
	} );
} );
