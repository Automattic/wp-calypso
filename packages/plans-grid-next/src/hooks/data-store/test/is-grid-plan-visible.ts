/**
 * @vitest-environment jsdom
 */
import {
	PLAN_BUSINESS,
	PLAN_BUSINESS_MONTHLY,
	PLAN_ECOMMERCE,
	PLAN_ECOMMERCE_MONTHLY,
	PLAN_PERSONAL,
	PLAN_PERSONAL_MONTHLY,
	PLAN_PREMIUM_MONTHLY,
} from '@automattic/calypso-products';
import { vi } from 'vitest';
import { getVisibleGridPlanSlugs, isGridPlanVisible } from '../use-grid-plans';
import type { PlanSlug } from '@automattic/calypso-products';

vi.mock( 'i18n-calypso', () => {
	const translate = ( text: string ) => text;
	return {
		default: { translate },
		translate,
		useTranslate: () => translate,
		localize: ( component: unknown ) => component,
		useRtl: () => false,
	};
} );

const GRID_PLANS: PlanSlug[] = [
	PLAN_PERSONAL,
	PLAN_PREMIUM_MONTHLY,
	PLAN_BUSINESS_MONTHLY,
	PLAN_ECOMMERCE_MONTHLY,
];

describe( 'isGridPlanVisible', () => {
	it.each( [
		[
			'the site feature list, across billing terms',
			'videopress',
			[ PLAN_BUSINESS, PLAN_ECOMMERCE ],
			[ PLAN_PERSONAL, PLAN_BUSINESS_MONTHLY, PLAN_ECOMMERCE_MONTHLY ],
		],
		[
			'the site feature list over the plan definitions',
			'antispam',
			[ PLAN_BUSINESS, PLAN_ECOMMERCE ],
			[ PLAN_PERSONAL, PLAN_BUSINESS_MONTHLY, PLAN_ECOMMERCE_MONTHLY ],
		],
		[ 'the plan definitions without a list', 'republicize', undefined, GRID_PLANS ],
	] )(
		'shows the current plan and the plans with the feature, from %s',
		( _, selectedFeature, plansWithSelectedFeature, expected ) => {
			const visible = GRID_PLANS.filter( ( gridPlanSlug ) =>
				isGridPlanVisible( {
					gridPlanSlug,
					planSlugsForIntent: GRID_PLANS,
					isDisplayingPlansNeededForFeature: true,
					selectedFeature,
					plansWithSelectedFeature,
					currentPlanSlug: PLAN_PERSONAL,
				} )
			);

			expect( visible ).toEqual( expected );
		}
	);

	it.each( [
		[ 'hides', 'lacks', [ PLAN_BUSINESS ], false ],
		[ 'shows', 'has', [ PLAN_PERSONAL, PLAN_BUSINESS ], true ],
	] )(
		'%s the current plan on another billing term when it %s the feature',
		( _verb, _has, plansWithSelectedFeature, expected ) => {
			expect(
				isGridPlanVisible( {
					gridPlanSlug: PLAN_PERSONAL,
					planSlugsForIntent: [ PLAN_PERSONAL ],
					isDisplayingPlansNeededForFeature: true,
					selectedFeature: 'videopress',
					plansWithSelectedFeature,
					currentPlanSlug: PLAN_PERSONAL_MONTHLY,
				} )
			).toBe( expected );
		}
	);
} );

describe( 'getVisibleGridPlanSlugs', () => {
	const planSlugs = [ PLAN_PERSONAL, PLAN_BUSINESS ];

	it.each( [
		[ 'keeps only the plans with the feature', [ PLAN_BUSINESS ], [ PLAN_BUSINESS ] ],
		[ 'shows every plan when none has the feature', undefined, planSlugs ],
	] )( '%s', ( _, plansWithSelectedFeature, expected ) => {
		expect(
			getVisibleGridPlanSlugs( {
				planSlugs,
				planSlugsForIntent: planSlugs,
				isDisplayingPlansNeededForFeature: true,
				selectedFeature: 'videopress',
				plansWithSelectedFeature,
				currentPlanSlug: PLAN_PERSONAL_MONTHLY,
			} )
		).toEqual( expected );
	} );
} );
