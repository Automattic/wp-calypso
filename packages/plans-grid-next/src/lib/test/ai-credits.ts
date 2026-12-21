/**
 * @vitest-environment jsdom
 */
import {
	FEATURE_AD_FREE_EXPERIENCE,
	FEATURE_CUSTOM_DOMAIN,
	FEATURE_GUIDED_WEBSITE_BUILDER,
	FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED,
	FEATURE_UNLIMITED_ENTITIES,
	PLAN_BUSINESS,
	PLAN_ECOMMERCE_MONTHLY,
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM_MONTHLY,
} from '@automattic/calypso-products';
import { vi } from 'vitest';
import {
	getAiCreditsComparisonLabel,
	getMonthlyAiCredits,
	withAiCreditsDescription,
	withAiCreditsForPlanCard,
} from '../ai-credits';
import type { FeatureObject } from '@automattic/calypso-products';
import type { useTranslate } from 'i18n-calypso';

vi.mock( 'i18n-calypso', async () => ( {
	...( await vi.importActual< typeof import( 'i18n-calypso' ) >( 'i18n-calypso' ) ),
	// requireActual( calypso-products ) reaches @automattic/components, which localizes a class
	// component at module scope.
	localize: ( component: unknown ) => component,
} ) );

const translate = ( ( text: string, options?: { args?: Record< string, string > } ) =>
	text.replace( /%\((\w+)\)s/g, ( _, key ) => options?.args?.[ key ] ?? '' ) ) as ReturnType<
	typeof useTranslate
>;

const feature = ( slug: string ) =>
	( {
		getSlug: () => slug,
		getTitle: () => 'Original title',
		getDescription: () => 'Original description',
	} ) as FeatureObject;

describe( 'getMonthlyAiCredits', () => {
	it( 'gives each paid plan its monthly allowance, on any term', () => {
		expect( getMonthlyAiCredits( PLAN_PERSONAL ) ).toBe( 10000 );
		expect( getMonthlyAiCredits( PLAN_PREMIUM_MONTHLY ) ).toBe( 30000 );
		expect( getMonthlyAiCredits( PLAN_BUSINESS ) ).toBe( 100000 );
		expect( getMonthlyAiCredits( PLAN_ECOMMERCE_MONTHLY ) ).toBe( 100000 );
	} );

	it( 'gives the Free plan none', () => {
		expect( getMonthlyAiCredits( PLAN_FREE ) ).toBeUndefined();
	} );
} );

describe( 'withAiCreditsForPlanCard', () => {
	const slugsAndTitles = ( features: FeatureObject[] ) =>
		features.map( ( f ) => [ f.getSlug(), f.getTitle() ] );

	it( 'shows the plan’s allowance in place of the guided website builder, after the domain', () => {
		const result = withAiCreditsForPlanCard(
			[
				feature( FEATURE_UNLIMITED_ENTITIES ),
				feature( FEATURE_CUSTOM_DOMAIN ),
				feature( FEATURE_AD_FREE_EXPERIENCE ),
				feature( FEATURE_GUIDED_WEBSITE_BUILDER ),
			],
			PLAN_PREMIUM_MONTHLY,
			translate
		);

		expect( slugsAndTitles( result ) ).toEqual( [
			[ FEATURE_UNLIMITED_ENTITIES, 'Original title' ],
			[ FEATURE_CUSTOM_DOMAIN, 'Original title' ],
			[ FEATURE_GUIDED_WEBSITE_BUILDER, '30,000 monthly AI credits to build your site' ],
			[ FEATURE_AD_FREE_EXPERIENCE, 'Original title' ],
		] );
		expect( result[ 2 ].getDescription?.() ).toMatch( /^AI credits power the WordPress Agent/ );
	} );

	it( 'replaces the limited builder that Personal lists', () => {
		const result = withAiCreditsForPlanCard(
			[ feature( FEATURE_CUSTOM_DOMAIN ), feature( FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED ) ],
			PLAN_PERSONAL,
			translate
		);

		expect( result[ 1 ].getTitle() ).toBe( '10,000 monthly AI credits to build your site' );
	} );

	it( 'keeps the credits where they were when the plan lists no domain', () => {
		const result = withAiCreditsForPlanCard(
			[
				feature( FEATURE_UNLIMITED_ENTITIES ),
				feature( FEATURE_AD_FREE_EXPERIENCE ),
				feature( FEATURE_GUIDED_WEBSITE_BUILDER ),
			],
			PLAN_BUSINESS,
			translate
		);

		expect( result.map( ( f ) => f.getSlug() ) ).toEqual( [
			FEATURE_UNLIMITED_ENTITIES,
			FEATURE_AD_FREE_EXPERIENCE,
			FEATURE_GUIDED_WEBSITE_BUILDER,
		] );
	} );

	it( 'leaves the list alone without a builder feature or an allowance', () => {
		const features = [ feature( FEATURE_CUSTOM_DOMAIN ) ];
		const freeFeatures = [ feature( FEATURE_GUIDED_WEBSITE_BUILDER ) ];

		expect( withAiCreditsForPlanCard( features, PLAN_PERSONAL, translate ) ).toBe( features );
		expect( withAiCreditsForPlanCard( freeFeatures, PLAN_FREE, translate ) ).toBe( freeFeatures );
	} );
} );

describe( 'getAiCreditsComparisonLabel', () => {
	it( 'labels the plan’s comparison grid cell with its allowance', () => {
		expect( getAiCreditsComparisonLabel( PLAN_BUSINESS, translate ) ).toBe(
			'100,000 monthly AI credits'
		);
		expect( getAiCreditsComparisonLabel( PLAN_FREE, translate ) ).toBeUndefined();
	} );
} );

describe( 'withAiCreditsDescription', () => {
	it( 'keeps the guided website builder title and explains AI credits in the tooltip', () => {
		const result = withAiCreditsDescription( feature( FEATURE_GUIDED_WEBSITE_BUILDER ), translate );

		expect( result.getTitle() ).toBe( 'Original title' );
		expect( result.getDescription?.() ).toMatch( /^AI credits power the WordPress Agent/ );
	} );
} );
