import { DotcomPlans } from '@automattic/api-core';
import {
	isEligibleForSiteOverviewUpsells,
	normalizeSiteOverviewUpsellsVariation,
} from '../site-overview-upsells';
import type { Site } from '@automattic/api-core';

const freeSite = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	plan: { product_slug: DotcomPlans.FREE_PLAN, is_free: true },
} as unknown as Site;

describe( 'normalizeSiteOverviewUpsellsVariation', () => {
	test.each( [ 'control', 'domain_card', 'plan_card', 'upgrade_button' ] )(
		'keeps the known variation %s',
		( variation ) => {
			expect( normalizeSiteOverviewUpsellsVariation( variation ) ).toBe( variation );
		}
	);

	test.each( [ null, undefined, '', 'something_else' ] )( 'treats %s as control', ( variation ) => {
		expect( normalizeSiteOverviewUpsellsVariation( variation ) ).toBe( 'control' );
	} );
} );

describe( 'isEligibleForSiteOverviewUpsells', () => {
	test( 'includes a site on the Free plan', () => {
		expect( isEligibleForSiteOverviewUpsells( freeSite ) ).toBe( true );
	} );

	test( 'leaves out a paid site', () => {
		expect(
			isEligibleForSiteOverviewUpsells( {
				...freeSite,
				plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
			} as unknown as Site )
		).toBe( false );
	} );

	test.each( [
		[ 'a free site on Atomic, a funnel preview', { is_wpcom_atomic: true } ],
		[ 'a staging site', { is_wpcom_staging_site: true } ],
		[ 'an A4A dev site', { is_a4a_dev_site: true } ],
		[ 'a self-hosted Jetpack site', { jetpack: true, jetpack_connection: true } ],
	] )( 'leaves out %s', ( _, overrides ) => {
		expect( isEligibleForSiteOverviewUpsells( { ...freeSite, ...overrides } as Site ) ).toBe(
			false
		);
	} );
} );
