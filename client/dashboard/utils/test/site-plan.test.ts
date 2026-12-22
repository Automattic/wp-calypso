/**
 * @vitest-environment jsdom
 */

import { getSitePlanDisplayName, isSitePlanBigSkyTrial } from '../site-plan';
import type { Site } from '@automattic/api-core';

describe( 'getSitePlanDisplayName', () => {
	test( 'for staging sites, it renders "Staging Site"', () => {
		const site = {
			is_wpcom_staging_site: true,
		} as Site;
		expect( getSitePlanDisplayName( site ) ).toBe( 'Staging Site' );
	} );

	test( 'for self-hosted, Jetpack-connected sites, active Jetpack plugin, it renders the full Jetpack plan name', () => {
		const site = {
			is_wpcom_atomic: false,
			jetpack_connection: true,
			jetpack: true,
			plan: {
				product_slug: 'jetpack_free',
				product_name_short: 'Free',
				product_name_en: 'Jetpack Free',
			},
		} as Site;
		expect( getSitePlanDisplayName( site ) ).toBe( 'Jetpack Free' );
	} );
} );

describe( 'isSitePlanBigSkyTrial', () => {
	const aiBuilderSite = ( productSlug: string ) =>
		( {
			launch_status: 'unlaunched',
			options: { site_creation_flow: 'ai-site-builder' },
			plan: { product_slug: productSlug },
		} ) as Site;

	test.each( [ 'personal-bundle', 'value_bundle', 'business-bundle', 'ecommerce-bundle' ] )(
		'is false for an AI-built site already on %s',
		( productSlug ) => {
			expect( isSitePlanBigSkyTrial( aiBuilderSite( productSlug ) ) ).toBe( false );
		}
	);

	test( 'is true for an AI-built site on the free plan', () => {
		expect( isSitePlanBigSkyTrial( aiBuilderSite( 'free_plan' ) ) ).toBe( true );
	} );
} );
