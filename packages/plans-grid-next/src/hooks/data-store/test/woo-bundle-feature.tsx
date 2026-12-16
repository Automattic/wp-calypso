/**
 * @vitest-environment jsdom
 */

import {
	FEATURE_PAYMENT_BUTTONS_JP,
	FEATURE_SIMPLE_PAYMENTS,
	FEATURE_WOO_BUNDLE_BOOKINGS,
	FEATURE_WOO_BUNDLE_PAYMENTS,
	PLAN_BUSINESS,
	PLAN_BUSINESS_MONTHLY,
	PLAN_ECOMMERCE,
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM,
	getFeaturesList,
	getPlanFeaturesGroupedForComparisonGrid,
} from '@automattic/calypso-products';
import { renderHook } from '@testing-library/react';
import usePlanFeaturesForGridPlans from '../use-plan-features-for-grid-plans';
import useRestructuredPlanFeaturesForComparisonGrid from '../use-restructured-plan-features-for-comparison-grid';
import type { GridPlan } from '../../../types';

const WOO_BUNDLE_FEATURES = [ FEATURE_WOO_BUNDLE_PAYMENTS, FEATURE_WOO_BUNDLE_BOOKINGS ];

const toGridPlans = ( planSlugs: string[] ) =>
	planSlugs.map( ( planSlug ) => ( { planSlug } ) ) as Omit< GridPlan, 'features' >[];

function cardFeatures( planSlug: string, showWooBundle: boolean ) {
	const { result } = renderHook( () =>
		usePlanFeaturesForGridPlans( {
			gridPlans: toGridPlans( [ planSlug ] ),
			allFeaturesList: getFeaturesList(),
			usePlansGridRedesignFeatures: true,
			showWooBundle,
		} )
	);

	return result.current[ planSlug ].wpcomFeatures;
}

const cardFeatureSlugs = ( planSlug: string, showWooBundle: boolean ) =>
	cardFeatures( planSlug, showWooBundle ).map( ( feature ) => feature.getSlug() );

const comparisonRows = ( showWooBundle: boolean ) =>
	Object.values(
		getPlanFeaturesGroupedForComparisonGrid( { isExperimentVariant: true, showWooBundle } )
	).flatMap( ( group ) => group?.getFeatures() ?? [] );

describe( 'woo_on_business experiment variant', () => {
	describe( 'plan cards', () => {
		it.each( [ PLAN_BUSINESS, PLAN_BUSINESS_MONTHLY, PLAN_ECOMMERCE ] )(
			'replaces the payment buttons with the payments and bookings lines on %s',
			( planSlug ) => {
				const controlSlugs = cardFeatureSlugs( planSlug, false );
				const slugs = cardFeatureSlugs( planSlug, true );
				const paymentsIndex = controlSlugs.indexOf( FEATURE_SIMPLE_PAYMENTS );

				expect( paymentsIndex ).toBeGreaterThan( -1 );
				expect( slugs ).not.toContain( FEATURE_SIMPLE_PAYMENTS );
				expect( slugs.slice( paymentsIndex, paymentsIndex + 2 ) ).toEqual( WOO_BUNDLE_FEATURES );
				expect( slugs ).toHaveLength( controlSlugs.length + 1 );
			}
		);

		it( 'marks the Business payments line as new', () => {
			const features = cardFeatures( PLAN_BUSINESS, true );
			const badgeFor = ( slug: string ) =>
				features.find( ( feature ) => feature.getSlug() === slug )?.badgeText;

			expect( badgeFor( FEATURE_WOO_BUNDLE_PAYMENTS ) ).toBe( 'New' );
			expect( badgeFor( FEATURE_WOO_BUNDLE_BOOKINGS ) ).toBeUndefined();
		} );

		it.each( [ PLAN_BUSINESS, PLAN_ECOMMERCE ] )(
			'keeps the payment buttons in the payments line on %s',
			( planSlug ) => {
				const paymentsFeature = cardFeatures( planSlug, true ).find(
					( feature ) => feature.getSlug() === FEATURE_WOO_BUNDLE_PAYMENTS
				);

				expect( paymentsFeature?.getTitle() ).toBe( 'Subscriptions, tickets, and payment buttons' );
			}
		);

		it( 'does not badge the Commerce lines', () => {
			const features = cardFeatures( PLAN_ECOMMERCE, true );

			features
				.filter( ( feature ) => WOO_BUNDLE_FEATURES.includes( feature.getSlug() ) )
				.forEach( ( feature ) => expect( feature.badgeText ).toBeUndefined() );
		} );

		it.each( [ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM ] )( 'leaves %s alone', ( planSlug ) => {
			expect( cardFeatureSlugs( planSlug, true ) ).toEqual( cardFeatureSlugs( planSlug, false ) );
		} );

		it.each( [ PLAN_BUSINESS, PLAN_ECOMMERCE ] )( 'keeps the control list on %s', ( planSlug ) => {
			const slugs = cardFeatureSlugs( planSlug, false );

			expect( slugs ).toContain( FEATURE_SIMPLE_PAYMENTS );
			WOO_BUNDLE_FEATURES.forEach( ( slug ) => expect( slugs ).not.toContain( slug ) );
		} );
	} );

	describe( 'comparison grid', () => {
		it( 'has the payments and bookings rows after the payment buttons in the variant only', () => {
			const rows = comparisonRows( true );
			const paymentButtonsIndex = rows.indexOf( FEATURE_PAYMENT_BUTTONS_JP );

			expect( rows.slice( paymentButtonsIndex + 1, paymentButtonsIndex + 3 ) ).toEqual(
				WOO_BUNDLE_FEATURES
			);
			WOO_BUNDLE_FEATURES.forEach( ( slug ) =>
				expect( comparisonRows( false ) ).not.toContain( slug )
			);
		} );

		it( 'titles the payments row without the payment buttons, which have their own row', () => {
			expect( getFeaturesList()[ FEATURE_WOO_BUNDLE_PAYMENTS ].getTitle() ).toBe(
				'Sell subscriptions and tickets'
			);
		} );

		const comparisonFeatureSlugs = ( lineup: string[], planSlug: string ) => {
			const { result } = renderHook( () =>
				useRestructuredPlanFeaturesForComparisonGrid( {
					gridPlans: toGridPlans( lineup ),
					allFeaturesList: getFeaturesList(),
				} )
			);

			return result.current[ planSlug ].wpcomFeatures.map( ( feature ) => feature.getSlug() );
		};

		it.each( [ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM ] )(
			'does not include them on %s',
			( planSlug ) => {
				const slugs = comparisonFeatureSlugs(
					[ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM, PLAN_BUSINESS, PLAN_ECOMMERCE ],
					planSlug
				);

				WOO_BUNDLE_FEATURES.forEach( ( slug ) => expect( slugs ).not.toContain( slug ) );
			}
		);

		it.each( [ PLAN_BUSINESS, PLAN_ECOMMERCE ] )(
			'includes them on %s without the plans before it',
			( planSlug ) => {
				const slugs = comparisonFeatureSlugs( [ planSlug ], planSlug );

				WOO_BUNDLE_FEATURES.forEach( ( slug ) => expect( slugs ).toContain( slug ) );
			}
		);
	} );
} );
