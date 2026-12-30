/**
 * @vitest-environment jsdom
 */

import {
	FEATURE_NEWSLETTERS_RSS,
	FEATURE_PODCAST_FEED,
	FEATURE_PODCASTING,
	FEATURE_VIDEO_UPLOADS,
	PLAN_BUSINESS,
	PLAN_ECOMMERCE,
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM,
	getFeaturesList,
	getPlanFeaturesGroupedForComparisonGrid,
} from '@automattic/calypso-products';
import { renderHook } from '@testing-library/react';
import useRestructuredPlanFeaturesForComparisonGrid from '../use-restructured-plan-features-for-comparison-grid';
import type { GridPlan, PlansIntent } from '../../../types';

const LINEUP = [ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM, PLAN_BUSINESS, PLAN_ECOMMERCE ];

// No intent gets the differentiation lists; a curated intent gets the default ones.
const VARIANTS: [ string, PlansIntent | undefined, boolean ][] = [
	[ 'differentiation lists', undefined, true ],
	[ 'default lists', 'plans-newsletter', false ],
];

function planFeatureSlugs( intent?: PlansIntent ) {
	const { result } = renderHook( () =>
		useRestructuredPlanFeaturesForComparisonGrid( {
			gridPlans: LINEUP.map( ( planSlug ) => ( { planSlug } ) ) as Omit< GridPlan, 'features' >[],
			allFeaturesList: getFeaturesList(),
			intent,
		} )
	);

	return Object.fromEntries(
		LINEUP.map( ( planSlug ) => [
			planSlug,
			[
				...result.current[ planSlug ].wpcomFeatures,
				...result.current[ planSlug ].jetpackFeatures,
			].map( ( feature ) => feature.getSlug() ),
		] )
	);
}

describe.each( VARIANTS )( 'podcasting rows with the %s', ( _, intent, isExperimentVariant ) => {
	it( 'has both rows in the comparison grid', () => {
		const rows = Object.values(
			getPlanFeaturesGroupedForComparisonGrid( { isExperimentVariant } )
		).flatMap( ( group ) => group?.getFeatures() ?? [] );

		expect( rows ).toContain( FEATURE_PODCAST_FEED );
		expect( rows ).toContain( FEATURE_PODCASTING );
	} );

	it( 'ticks the podcast feed on every plan', () => {
		const slugs = planFeatureSlugs( intent );

		LINEUP.forEach( ( planSlug ) => expect( slugs[ planSlug ] ).toContain( FEATURE_PODCAST_FEED ) );
	} );

	it( 'ticks the podcast dashboard from Premium up', () => {
		const slugs = planFeatureSlugs( intent );

		expect( slugs[ PLAN_FREE ] ).not.toContain( FEATURE_PODCASTING );
		expect( slugs[ PLAN_PERSONAL ] ).not.toContain( FEATURE_PODCASTING );
		[ PLAN_PREMIUM, PLAN_BUSINESS, PLAN_ECOMMERCE ].forEach( ( planSlug ) =>
			expect( slugs[ planSlug ] ).toContain( FEATURE_PODCASTING )
		);
	} );
} );

describe.each( VARIANTS )( 'newsletter row with the %s', ( _, intent ) => {
	it( 'ticks the newsletter on every plan', () => {
		const slugs = planFeatureSlugs( intent );

		LINEUP.forEach( ( planSlug ) =>
			expect( slugs[ planSlug ] ).toContain( FEATURE_NEWSLETTERS_RSS )
		);
	} );
} );

describe( 'VideoPress row with the differentiation lists', () => {
	it( 'ticks VideoPress on Business and Commerce only', () => {
		const slugs = planFeatureSlugs();

		[ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM ].forEach( ( planSlug ) =>
			expect( slugs[ planSlug ] ).not.toContain( FEATURE_VIDEO_UPLOADS )
		);
		[ PLAN_BUSINESS, PLAN_ECOMMERCE ].forEach( ( planSlug ) =>
			expect( slugs[ planSlug ] ).toContain( FEATURE_VIDEO_UPLOADS )
		);
	} );
} );
