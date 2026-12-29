/**
 * @vitest-environment jsdom
 */

import {
	FEATURE_BLAZE_AD_CREDITS,
	FEATURE_CONNECT_AI_AGENTS,
	FEATURE_DEV_TOOLS,
	FEATURE_GUIDED_WEBSITE_BUILDER,
	FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED,
	FEATURE_PREMIUM_STORE_THEMES,
	FEATURE_SITE_STAGING_SITES,
	PLAN_BUSINESS,
	PLAN_ECOMMERCE,
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM,
	WPCOM_FEATURES_PREMIUM_THEMES_UNLIMITED,
	getFeaturesList,
	getPlanFeaturesGroupedForComparisonGrid,
} from '@automattic/calypso-products';
import { setGeoLocation, setLocale } from '@automattic/number-formatters';
import { renderHook } from '@testing-library/react';
import i18n from 'i18n-calypso';
import { withAdCreditCurrency } from '../../../lib/get-plan-features-object';
import usePlanFeaturesForGridPlans from '../use-plan-features-for-grid-plans';
import useRestructuredPlanFeaturesForComparisonGrid from '../use-restructured-plan-features-for-comparison-grid';
import type { GridPlan } from '../../../types';

const PAID_PLANS = [ PLAN_PERSONAL, PLAN_PREMIUM, PLAN_BUSINESS, PLAN_ECOMMERCE ];

const toGridPlans = ( planSlugs: string[] ) =>
	planSlugs.map( ( planSlug ) => ( { planSlug } ) ) as Omit< GridPlan, 'features' >[];

function cardFeatures(
	planSlug: string,
	useMcpFeature: boolean,
	currencyCode = 'USD',
	selectedFeature?: string
) {
	const { result } = renderHook( () =>
		usePlanFeaturesForGridPlans( {
			selectedFeature,
			gridPlans: [ { planSlug, pricing: { currencyCode } } ] as Omit< GridPlan, 'features' >[],
			allFeaturesList: getFeaturesList(),
			usePlansGridRedesignFeatures: true,
			useMcpFeature,
		} )
	);

	return result.current[ planSlug ].wpcomFeatures;
}

const cardFeatureSlugs = ( planSlug: string, useMcpFeature: boolean ) =>
	cardFeatures( planSlug, useMcpFeature ).map( ( feature ) => feature.getSlug() );

const comparisonRows = ( useMcpFeature: boolean ) =>
	Object.values(
		getPlanFeaturesGroupedForComparisonGrid( { isExperimentVariant: true, useMcpFeature } )
	).flatMap( ( group ) => group?.getFeatures() ?? [] );

describe( 'mcp_features experiment variant', () => {
	describe( 'plan cards', () => {
		it.each( PAID_PLANS )( 'lists AI agents instead of premium themes on %s', ( planSlug ) => {
			const slugs = cardFeatureSlugs( planSlug, true );
			const builderIndex = slugs.findIndex(
				( slug ) =>
					slug === FEATURE_GUIDED_WEBSITE_BUILDER || slug === FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED
			);

			expect( slugs[ builderIndex + 1 ] ).toBe( FEATURE_CONNECT_AI_AGENTS );
			expect( slugs ).not.toContain( WPCOM_FEATURES_PREMIUM_THEMES_UNLIMITED );
			expect( slugs ).not.toContain( FEATURE_PREMIUM_STORE_THEMES );
		} );

		it.each( PAID_PLANS )( 'keeps premium themes in control on %s', ( planSlug ) => {
			const slugs = cardFeatureSlugs( planSlug, false );

			expect( slugs ).not.toContain( FEATURE_CONNECT_AI_AGENTS );
			expect(
				slugs.includes( WPCOM_FEATURES_PREMIUM_THEMES_UNLIMITED ) ||
					slugs.includes( FEATURE_PREMIUM_STORE_THEMES )
			).toBe( true );
		} );

		it( 'leaves the Free plan alone', () => {
			expect( cardFeatureSlugs( PLAN_FREE, true ) ).toEqual( cardFeatureSlugs( PLAN_FREE, false ) );
		} );
	} );

	describe( 'comparison grid', () => {
		it( 'has an AI agents row in the variant only', () => {
			expect( comparisonRows( true ) ).toContain( FEATURE_CONNECT_AI_AGENTS );
			expect( comparisonRows( false ) ).not.toContain( FEATURE_CONNECT_AI_AGENTS );
		} );

		const hasAgentsFeature = ( lineup: string[], planSlug: string ) => {
			const { result } = renderHook( () =>
				useRestructuredPlanFeaturesForComparisonGrid( {
					gridPlans: toGridPlans( lineup ),
					allFeaturesList: getFeaturesList(),
				} )
			);

			return result.current[ planSlug ].wpcomFeatures.some(
				( feature ) => feature.getSlug() === FEATURE_CONNECT_AI_AGENTS
			);
		};

		it( 'does not include AI agents on Free', () => {
			expect( hasAgentsFeature( [ PLAN_FREE, ...PAID_PLANS ], PLAN_FREE ) ).toBe( false );
		} );

		it.each( PAID_PLANS )( 'includes AI agents on %s without the plans before it', ( planSlug ) => {
			expect( hasAgentsFeature( [ planSlug ], planSlug ) ).toBe( true );
		} );
	} );
} );

describe( 'staging site now that dev tools are on all paid plans', () => {
	it.each( [ PLAN_BUSINESS, PLAN_ECOMMERCE ] )(
		'replaces the dev tools on the %s card as "Staging site"',
		( planSlug ) => {
			[ false, true ].forEach( ( useMcpFeature ) => {
				const features = cardFeatures( planSlug, useMcpFeature );
				const stagingFeature = features.find(
					( feature ) => feature.getSlug() === FEATURE_SITE_STAGING_SITES
				);

				expect( stagingFeature?.getTitle() ).toBe( 'Staging site' );
				expect( features.map( ( feature ) => feature.getSlug() ) ).not.toContain(
					FEATURE_DEV_TOOLS
				);
			} );
		}
	);

	it( 'keeps "Free staging site" in the comparison grid', () => {
		const { result } = renderHook( () =>
			useRestructuredPlanFeaturesForComparisonGrid( {
				gridPlans: toGridPlans( [ PLAN_BUSINESS ] ),
				allFeaturesList: getFeaturesList(),
			} )
		);
		const stagingFeature = result.current[ PLAN_BUSINESS ].wpcomFeatures.find(
			( feature ) => feature.getSlug() === FEATURE_SITE_STAGING_SITES
		);

		expect( stagingFeature?.getTitle() ).toBe( 'Free staging site' );
	} );
} );

describe( 'Blaze ad credits', () => {
	afterEach( () => {
		setGeoLocation( '' );
		setLocale( 'en' );
		i18n.setLocale( { '': { localeSlug: 'en' } } );
	} );

	it( 'keeps existing translations until the amount placeholders are translated', () => {
		i18n.setLocale( {
			'': { localeSlug: 'fr' },
			'$200 in ad credits': [ '200 $ de crédits publicitaires' ],
			'Free advertising credits worth $200': [ '200 $ de crédits publicitaires inclus' ],
		} );
		const card = cardFeatures( PLAN_BUSINESS, false, 'EUR' ).find(
			( item ) => item.getSlug() === FEATURE_BLAZE_AD_CREDITS
		);
		expect( card?.getTitle() ).toBe( '200 $ de crédits publicitaires' );
		expect(
			getFeaturesList()[ FEATURE_BLAZE_AD_CREDITS ].getTitle( { isExperimentVariant: true } )
		).toBe( '200 $ de crédits publicitaires inclus' );

		setGeoLocation( 'AU' );
		i18n.setLocale( {
			'': { localeSlug: 'fr-ca' },
			'$200 in ad credits': [ '200 $ de crédits publicitaires' ],
			'%(amount)s in ad credits': [ 'Crédits publicitaires de %(amount)s' ],
		} );
		expect( card?.getTitle() ).toBe( 'Crédits publicitaires de US$200' );
	} );

	it( 'keeps the currency after the amount when the locale requires it', () => {
		setLocale( 'fr' );
		setGeoLocation( 'AU' );
		const feature = cardFeatures( PLAN_BUSINESS, false, 'EUR' ).find(
			( item ) => item.getSlug() === FEATURE_BLAZE_AD_CREDITS
		);
		expect( feature?.getTitle() ).toBe( '200\u00a0US$ in ad credits' );
	} );

	it( 'identifies US dollars beside euro prices even in the US', () => {
		setGeoLocation( 'US' );
		const feature = cardFeatures( PLAN_BUSINESS, false, 'EUR', FEATURE_BLAZE_AD_CREDITS ).find(
			( item ) => item.getSlug() === FEATURE_BLAZE_AD_CREDITS
		);
		expect( feature?.getTitle() ).toBe( 'US$200 in ad credits' );
	} );

	it( 'uses the country available when a cached title is displayed', () => {
		setGeoLocation( 'US' );
		const feature = withAdCreditCurrency( getFeaturesList()[ FEATURE_BLAZE_AD_CREDITS ], [] );
		expect( feature.getTitle() ).toContain( '($200)' );
		setGeoLocation( 'AU' );
		expect( feature.getTitle() ).toContain( '(US$200)' );
	} );

	it.each( [
		[ 'US', '$200' ],
		[ 'AU', 'US$200' ],
	] )( 'shows the fixed US dollar amount in %s', ( country, amount ) => {
		setGeoLocation( country );
		const feature = withAdCreditCurrency( getFeaturesList()[ FEATURE_BLAZE_AD_CREDITS ], [] );
		const card = cardFeatures( PLAN_BUSINESS, false ).find(
			( item ) => item.getSlug() === FEATURE_BLAZE_AD_CREDITS
		);

		expect( card?.getTitle() ).toBe( `${ amount } in ad credits` );
		expect( feature.getTitle( { isExperimentVariant: true } ) ).toBe(
			`Free advertising credits worth ${ amount }`
		);
		expect( feature.getTitle() ).toBe( `Blaze - Free ad credits (${ amount })` );
		expect( feature.getDescription?.() ).toContain( `with ${ amount } in free Blaze ad credits` );
	} );
} );
