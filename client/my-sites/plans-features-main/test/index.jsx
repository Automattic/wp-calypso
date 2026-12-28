/**
 * @vitest-environment jsdom
 */

import {
	FEATURE_200GB_STORAGE,
	PLAN_FREE,
	PLAN_BUSINESS_MONTHLY,
	PLAN_BUSINESS,
	PLAN_BUSINESS_2_YEARS,
	PLAN_ECOMMERCE_MONTHLY,
	PLAN_ECOMMERCE,
	PLAN_ECOMMERCE_2_YEARS,
	PLAN_PREMIUM_MONTHLY,
	PLAN_PREMIUM,
	PLAN_PREMIUM_2_YEARS,
	PLAN_PERSONAL_MONTHLY,
	PLAN_PERSONAL,
	PLAN_PERSONAL_2_YEARS,
	PLAN_ENTERPRISE_GRID_WPCOM,
} from '@automattic/calypso-products';
import { browserLocation } from '@automattic/calypso-url';
import { Plans } from '@automattic/data-stores';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import {
	BLACK_FRIDAY_2026_COUPON,
	BLACK_FRIDAY_2026_START,
} from 'calypso/lib/promotions/black-friday-2026';
import usePlanDifferentiatorsExperiment from 'calypso/my-sites/plans-features-main/hooks/use-plan-differentiators-experiment';
import usePlansGridRedesignExperiment from 'calypso/my-sites/plans-features-main/hooks/use-plans-grid-redesign-experiment';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import useGenerateActionHook from '../hooks/use-generate-action-hook';
import useIntentFromSiteMeta from '../hooks/use-plan-intent-from-site-meta';
import PlansFeaturesMain from '../index';

vi.mock( '@automattic/calypso-config', async () => {
	const actualModule = await vi.importActual( '@automattic/calypso-config' );
	const actual = actualModule.default ?? actualModule;
	const bf = { flag: false };
	const config = Object.assign( ( key ) => actual( key ), actual );
	config.isEnabled = ( flag ) =>
		'black-friday-2026' === flag
			? bf.flag
			: 'plans/updated-storage-labels' === flag || actual.isEnabled( flag );
	return { __esModule: true, default: config, isEnabled: config.isEnabled, bf };
} );
const { bf: mockBf } = await import( '@automattic/calypso-config' );
vi.mock( 'calypso/components/marketing-message', () => ( { default: () => null } ) );
vi.mock( '@automattic/plans-grid-next', async () => ( {
	...( await vi.importActual( '@automattic/plans-grid-next' ) ),
	FeaturesGrid: ( { gridPlans } ) => (
		<div data-testid="plan-features">
			<div data-testid="visible-plans">
				{ JSON.stringify( gridPlans.map( ( { planSlug } ) => planSlug ) ) }
			</div>
		</div>
	),
	ComparisonGrid: ( { gridPlans, coupon } ) => (
		<div data-testid="compared-plans">
			{ coupon }
			{ JSON.stringify(
				gridPlans.map( ( { planSlug, features } ) => [
					planSlug,
					features.storageFeature?.getSlug(),
				] )
			) }
		</div>
	),
	PlanTypeSelector: () => <div>PlanTypeSelector</div>,
	usePlanFeaturesForGridPlans: vi.fn(),
	useRestructuredPlanFeaturesForComparisonGrid: vi.fn(),
} ) );
vi.mock( '../hooks/use-plan-intent-from-site-meta', () => ( { default: vi.fn() } ) );
vi.mock( '../hooks/use-generate-action-hook', () => ( {
	default: vi.fn( () => () => ( { primary: { callback: () => {} } } ) ),
} ) );
vi.mock( '../components/downgrade-confirmation-modal', () => ( {
	default: ( { isOpen, onConfirm } ) =>
		isOpen ? <button onClick={ onConfirm }>Confirm downgrade</button> : null,
} ) );
vi.mock( '../hooks/use-suggested-free-domain-from-paid-domain', () => ( {
	default: () => ( {
		wpcomFreeDomainSuggestion: { isLoading: false, result: { domain_name: 'suggestion.com' } },
		invalidateDomainSuggestionCache: () => {},
	} ),
} ) );
vi.mock( '../hooks/use-renewal-price-experiment', () => ( {
	useRenewalPricingExperiment: vi.fn( () => [ false, null ] ),
} ) );
vi.mock( 'calypso/my-sites/plans-features-main/hooks/use-plans-grid-redesign-experiment', () => ( {
	default: vi.fn( () => ( {
		isLoading: false,
		variant: 'control',
		usePlansGridRedesign: false,
		showDifferentiatorHeader: false,
		showEnterpriseBottomCard: false,
		showWooCommerceBottomCard: false,
		isExperimentEligible: false,
	} ) ),
} ) );
vi.mock( 'calypso/my-sites/plans-features-main/hooks/use-plan-differentiators-experiment', () => ( {
	default: vi.fn(),
} ) );
vi.mock( 'calypso/my-sites/plans-features-main/hooks/use-woo-bundle-experiment', () => ( {
	default: vi.fn( () => ( {
		isLoading: false,
		variant: 'control',
		showWooBundle: false,
		isExperimentEligible: false,
	} ) ),
} ) );
vi.mock( 'calypso/state/selectors/is-eligible-for-wpcom-monthly-plan', () => ( {
	default: vi.fn(),
} ) );
vi.mock( 'calypso/state/selectors/can-upgrade-to-plan', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSiteId: vi.fn(),
	getSelectedSite: vi.fn(),
} ) );
vi.mock( '@automattic/data-stores', async () => ( {
	...( await vi.importActual( '@automattic/data-stores' ) ),
	Plans: {
		...( await vi.importActual( '@automattic/data-stores' ) ).Plans,
		usePlans: vi.fn(),
		usePricingMetaForGridPlans: vi.fn(),
		useCurrentPlan: vi.fn(),
	},
	AddOns: {
		...( await vi.importActual( '@automattic/data-stores' ) ).AddOns,
		useStorageAddOns: vi.fn(),
	},
} ) );

vi.mock( 'calypso/components/data/query-active-promotions', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/components/data/query-products-list', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/blocks/black-friday-2026-banner', () => ( {
	default: () => <div data-testid="black-friday-2026-banner" />,
} ) );

const props = {
	selectedPlan: PLAN_FREE,
	translate: ( x ) => x,
	hidePlansFeatureComparison: true,
};

const emptyPlansIndexForMockedFeatures = {
	[ PLAN_FREE ]: null,
	[ PLAN_PERSONAL ]: null,
	[ PLAN_PREMIUM ]: null,
	[ PLAN_BUSINESS ]: null,
	[ PLAN_ECOMMERCE ]: null,
	[ PLAN_ENTERPRISE_GRID_WPCOM ]: null,
};

describe( 'PlansFeaturesMain', () => {
	beforeEach( () => {
		vi.clearAllMocks();

		useIntentFromSiteMeta.mockImplementation( () => ( {
			processing: false,
			intent: null,
		} ) );
		getSelectedSiteId.mockImplementation( () => 123 );
		Plans.usePlans.mockImplementation( () => ( {
			isFetching: false,
			data: emptyPlansIndexForMockedFeatures,
		} ) );
		Plans.usePricingMetaForGridPlans.mockImplementation( () => emptyPlansIndexForMockedFeatures );
		usePlansGridRedesignExperiment.mockImplementation( () => ( {
			isLoading: false,
			variant: 'control',
			usePlansGridRedesign: false,
			showDifferentiatorHeader: false,
			showEnterpriseBottomCard: false,
			showWooCommerceBottomCard: false,
			isExperimentEligible: false,
		} ) );
		usePlanDifferentiatorsExperiment.mockImplementation( () => ( {
			isLoading: false,
			variant: 'control',
			useReversedPlanOrder: false,
			isExperimentEligible: false,
		} ) );
	} );

	describe( 'PlansFeaturesMain.getPlansForPlanFeatures()', () => {
		test( 'Should render <PlanFeatures /> with default WPCOM plans', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } intent="plans-default-wpcom" /> );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL,
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> with default WPCOM plans most expensive first in the reversed order variant', () => {
			usePlanDifferentiatorsExperiment.mockImplementation( () => ( {
				isLoading: false,
				variant: 'reversed_order',
				useReversedPlanOrder: true,
				isExperimentEligible: true,
			} ) );

			renderWithProvider( <PlansFeaturesMain { ...props } intent="plans-default-wpcom" /> );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_ECOMMERCE,
					PLAN_BUSINESS,
					PLAN_PREMIUM,
					PLAN_PERSONAL,
					PLAN_FREE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> with Newsletter plans when called with newsletter intent', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } intent="plans-newsletter" /> );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM ] )
			);
		} );

		test( 'Should render <PlanFeatures /> with Newsletter plans when site with newsletter intent', () => {
			useIntentFromSiteMeta.mockImplementation( () => ( {
				processing: false,
				intent: 'plans-newsletter',
			} ) );
			renderWithProvider( <PlansFeaturesMain { ...props } /> );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_FREE, PLAN_PERSONAL, PLAN_PREMIUM ] )
			);
		} );

		test( 'Should fall back to default plans when the site intent leaves no plans to show', () => {
			useIntentFromSiteMeta.mockImplementation( () => ( {
				processing: false,
				intent: 'plans-newsletter',
			} ) );
			renderWithProvider(
				<PlansFeaturesMain { ...props } hideFreePlan hidePersonalPlan hidePremiumPlan />
			);
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_BUSINESS, PLAN_ECOMMERCE, PLAN_ENTERPRISE_GRID_WPCOM ] )
			);
		} );

		test( 'Should fall back to default plans when the site intent leaves only the current plan', () => {
			useIntentFromSiteMeta.mockImplementation( () => ( {
				processing: false,
				intent: 'plans-newsletter',
			} ) );
			renderWithProvider( <PlansFeaturesMain { ...props } hideFreePlan hidePersonalPlan /> );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should keep the site intent plans in signup even when only one plan remains', () => {
			useIntentFromSiteMeta.mockImplementation( () => ( {
				processing: false,
				intent: 'plans-newsletter',
			} ) );
			renderWithProvider(
				<PlansFeaturesMain { ...props } isInSignup hideFreePlan hidePersonalPlan />
			);
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_PREMIUM ] )
			);
		} );

		test( 'Should render <PlanFeatures /> with WP.com data-e2e-plans when requested', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } /> );

			// immediate parent is <div className="plans-wrapper">
			// data-e2e-plans is set on the parent of that
			expect( screen.getByTestId( 'plan-features' ).parentElement.parentElement ).toHaveAttribute(
				'data-e2e-plans',
				'wpcom'
			);
		} );

		test( 'Should render <PlanFeatures /> with monthly WP.com plans when requested', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } intervalType="monthly" /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL_MONTHLY,
					PLAN_PREMIUM_MONTHLY,
					PLAN_BUSINESS_MONTHLY,
					PLAN_ECOMMERCE_MONTHLY,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> with WP.com 2-year plans when requested ( by plan )', () => {
			renderWithProvider(
				<PlansFeaturesMain
					{ ...props }
					selectedPlan={ PLAN_PERSONAL_2_YEARS }
					intervalType={ null }
				/>
			);

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL_2_YEARS,
					PLAN_PREMIUM_2_YEARS,
					PLAN_BUSINESS_2_YEARS,
					PLAN_ECOMMERCE_2_YEARS,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> with WP.com 2-year plans when requested ( by interval )', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } intervalType="2yearly" /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL_2_YEARS,
					PLAN_PREMIUM_2_YEARS,
					PLAN_BUSINESS_2_YEARS,
					PLAN_ECOMMERCE_2_YEARS,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );
	} );

	test( 'Should update the collapsed comparison grid only when its plans change or it opens', async () => {
		const gridProps = { ...props, hidePlansFeatureComparison: false };
		const { rerender } = renderWithProvider( <PlansFeaturesMain { ...gridProps } /> );
		const comparedPlans = screen.getByTestId( 'compared-plans' );

		rerender( <PlansFeaturesMain { ...gridProps } coupon="COUPON" /> );
		expect( comparedPlans ).not.toHaveTextContent( 'COUPON' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Compare plans' } ) );
		expect( comparedPlans ).toHaveTextContent( 'COUPON' );

		await userEvent.click( screen.getAllByRole( 'button', { name: 'Hide comparison' } )[ 0 ] );
		rerender( <PlansFeaturesMain { ...gridProps } showLegacyStorageFeature /> );
		expect( comparedPlans ).toHaveTextContent( FEATURE_200GB_STORAGE );
		rerender(
			<PlansFeaturesMain { ...gridProps } showLegacyStorageFeature intervalType="monthly" />
		);
		expect( comparedPlans ).toHaveTextContent( PLAN_PERSONAL_MONTHLY );
	} );

	describe( 'PlansFeaturesMain. Downgrade flow (plans-upgrade-or-downgrade intent)', () => {
		// The dashboard "Change plan" button sends owners to the plan-upgrade
		// stepper flow with allow_downgrade=true, which resolves to the
		// 'plans-upgrade-or-downgrade' intent. Unlike 'plans-upgrade', that intent
		// must keep lower-tier plans visible so the user can downgrade. These tests
		// guard that behavior against Plans page UX changes.
		beforeEach( () => {
			Plans.useCurrentPlan.mockImplementation( () => ( { planSlug: PLAN_BUSINESS } ) );
		} );

		test( 'shows lower-tier plans (below the current plan) for the downgrade intent', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } intent="plans-upgrade-or-downgrade" /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL,
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'hides lower-tier plans for the upgrade-only intent (contrast)', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } intent="plans-upgrade" /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_BUSINESS, PLAN_ECOMMERCE, PLAN_ENTERPRISE_GRID_WPCOM ] )
			);
		} );
	} );

	describe( 'PlansFeaturesMain. Plan exclusion props', () => {
		test( 'Should render <PlanFeatures /> removing the free plan when hideFreePlan prop is present, regardless of its position', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } hideFreePlan /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_PERSONAL,
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> removing the Personal plan when hidePersonalPlan prop is present, regardless of its position', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } hidePersonalPlan /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> removing the Premium plan when hidePremiumPlan prop is present, regardless of its position', () => {
			renderWithProvider( <PlansFeaturesMain { ...props } hidePremiumPlan /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should render <PlanFeatures /> with the Personal plan and the Premium plan when hidePersonalPlan and hidePremiumPlan are false.', () => {
			renderWithProvider(
				<PlansFeaturesMain { ...props } hidePersonalPlan={ false } hidePremiumPlan={ false } />
			);

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_FREE,
					PLAN_PERSONAL,
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );
	} );

	describe( 'PlansFeaturesMain.getPlansForPlanFeatures() with tabs', () => {
		const myProps = {
			selectedPlan: PLAN_FREE,
			translate: ( x ) => x,
			hideFreePlan: true,
			withWPPlanTabs: true,
			planTypeSelector: null,
			hidePlansFeatureComparison: true,
		};

		beforeEach( () => {
			window.history.replaceState( null, '', window.location.pathname );
		} );

		test( 'Should render <PlanFeatures /> with tab picker when requested', () => {
			renderWithProvider( <PlansFeaturesMain { ...myProps } /> );

			expect( screen.getByText( 'PlanTypeSelector' ) ).toBeVisible();
		} );

		const redesignResult = {
			isLoading: false,
			usePlansGridRedesign: true,
			usePlansGridRedesignNewDescription: true,
			usePlansGridRedesignFeatures: true,
			showDifferentiatorHeader: false,
			showEnterpriseBottomCard: false,
			showWooCommerceBottomCard: false,
		};

		test( 'Should hide the plan type selector with the redesigned feature list in signup', () => {
			usePlansGridRedesignExperiment.mockImplementation( () => redesignResult );

			renderWithProvider( <PlansFeaturesMain { ...myProps } flowName="onboarding" isInSignup /> );

			expect( screen.queryByText( 'PlanTypeSelector' ) ).not.toBeInTheDocument();
		} );

		test( 'Should hide the plan type selector in signup for intents without a tailored feature list', () => {
			usePlansGridRedesignExperiment.mockImplementation( () => redesignResult );

			renderWithProvider(
				<PlansFeaturesMain
					{ ...myProps }
					flowName="site-migration"
					intent="plans-migration"
					isInSignup
				/>
			);

			expect( screen.queryByText( 'PlanTypeSelector' ) ).not.toBeInTheDocument();
		} );

		test( 'Should keep the plan type selector visible in signup for intents with a tailored feature list', () => {
			usePlansGridRedesignExperiment.mockImplementation( () => redesignResult );

			renderWithProvider(
				<PlansFeaturesMain
					{ ...myProps }
					flowName="newsletter"
					intent="plans-newsletter"
					isInSignup
				/>
			);

			expect( screen.getByText( 'PlanTypeSelector' ) ).toBeVisible();
		} );

		test( 'Should keep the plan type selector visible in signup for the Woo hosting solutions intent', () => {
			usePlansGridRedesignExperiment.mockImplementation( () => redesignResult );

			renderWithProvider(
				<PlansFeaturesMain
					{ ...myProps }
					flowName="onboarding"
					intent="plans-woo-hosting-solutions"
					isInSignup
				/>
			);

			expect( screen.getByText( 'PlanTypeSelector' ) ).toBeVisible();
		} );

		test( 'Should keep the plan type selector visible with the redesigned feature list outside signup', () => {
			usePlansGridRedesignExperiment.mockImplementation( () => redesignResult );

			renderWithProvider( <PlansFeaturesMain { ...myProps } /> );

			expect( screen.getByText( 'PlanTypeSelector' ) ).toBeVisible();
		} );

		test( 'Should display proper plans in personal tab', () => {
			renderWithProvider( <PlansFeaturesMain { ...myProps } customerType="personal" /> );

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_PERSONAL,
					PLAN_PREMIUM,
					PLAN_BUSINESS,
					PLAN_ECOMMERCE,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );

		test( 'Should display proper plans in personal tab (2y)', () => {
			renderWithProvider(
				<PlansFeaturesMain { ...myProps } customerType="personal" intervalType="2yearly" />
			);

			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [
					PLAN_PERSONAL_2_YEARS,
					PLAN_PREMIUM_2_YEARS,
					PLAN_BUSINESS_2_YEARS,
					PLAN_ECOMMERCE_2_YEARS,
					PLAN_ENTERPRISE_GRID_WPCOM,
				] )
			);
		} );
	} );

	describe( 'PlansFeaturesMain. onIntentResolved', () => {
		test( 'reports the intent prop', () => {
			const onIntentResolved = vi.fn();

			renderWithProvider(
				<PlansFeaturesMain
					{ ...props }
					intent="plans-newsletter"
					onIntentResolved={ onIntentResolved }
				/>
			);

			expect( onIntentResolved ).toHaveBeenCalledWith( 'plans-newsletter' );
		} );

		test( 'reports the default intent when no intent is provided', () => {
			const onIntentResolved = vi.fn();

			renderWithProvider(
				<PlansFeaturesMain { ...props } onIntentResolved={ onIntentResolved } />
			);

			expect( onIntentResolved ).toHaveBeenCalledWith( 'plans-default-wpcom' );
		} );

		test( 'reports the site-meta intent when no intent prop is provided', () => {
			useIntentFromSiteMeta.mockImplementation( () => ( {
				processing: false,
				intent: 'plans-newsletter',
			} ) );
			const onIntentResolved = vi.fn();

			renderWithProvider(
				<PlansFeaturesMain { ...props } onIntentResolved={ onIntentResolved } />
			);

			expect( onIntentResolved ).toHaveBeenCalledWith( 'plans-newsletter' );
			expect( onIntentResolved ).not.toHaveBeenCalledWith( 'plans-default-wpcom' );
		} );

		test( 'does not report while the site metadata is still loading', () => {
			useIntentFromSiteMeta.mockImplementation( () => ( {
				processing: true,
				intent: undefined,
			} ) );
			const onIntentResolved = vi.fn();

			renderWithProvider(
				<PlansFeaturesMain { ...props } onIntentResolved={ onIntentResolved } />
			);

			expect( onIntentResolved ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'PlansFeaturesMain. Black Friday 2026 bar', () => {
		let nowSpy;

		beforeEach( () => {
			nowSpy = vi.spyOn( Date, 'now' ).mockReturnValue( BLACK_FRIDAY_2026_START + 1000 );
			mockBf.flag = false;
		} );

		afterEach( () => {
			nowSpy.mockRestore();
		} );

		test( 'renders when the grid prices the sale coupon', async () => {
			renderWithProvider( <PlansFeaturesMain { ...props } coupon={ BLACK_FRIDAY_2026_COUPON } /> );

			expect( await screen.findByTestId( 'black-friday-2026-banner' ) ).toBeVisible();
		} );

		test.each( [
			[ 'a different coupon', 'OTHER' ],
			[ 'no coupon', undefined ],
		] )( 'does not render with %s', async ( _, coupon ) => {
			renderWithProvider( <PlansFeaturesMain { ...props } coupon={ coupon } /> );
			await act( async () => {} );

			expect( screen.queryByTestId( 'black-friday-2026-banner' ) ).not.toBeInTheDocument();
		} );

		test( 'does not render outside the sale even with the sale coupon', async () => {
			nowSpy.mockReturnValue( BLACK_FRIDAY_2026_START - 1 );
			renderWithProvider( <PlansFeaturesMain { ...props } coupon={ BLACK_FRIDAY_2026_COUPON } /> );
			await act( async () => {} );

			expect( screen.queryByTestId( 'black-friday-2026-banner' ) ).not.toBeInTheDocument();
		} );
	} );
	describe( 'PlansFeaturesMain. Checkout links built outside submit()', () => {
		const siteState = {
			sites: {
				items: { 123: { ID: 123, URL: 'https://example.wordpress.com' } },
				plans: {
					123: {
						data: [
							{ productSlug: PLAN_BUSINESS, currentPlan: true, expired: true },
							{ productSlug: PLAN_PERSONAL, availableForDowngrade: true },
						],
					},
				},
			},
		};
		const openCheckoutFromDowngrade = async () => {
			Plans.useCurrentPlan.mockImplementation( () => ( {
				planSlug: PLAN_BUSINESS,
				productSlug: PLAN_BUSINESS,
			} ) );
			renderWithProvider(
				<PlansFeaturesMain { ...props } siteId={ 123 } intent="plans-upgrade-or-downgrade" />,
				{
					initialState: siteState,
				}
			);
			const { showModalAndExit } = useGenerateActionHook.mock.calls.at( -1 )[ 0 ];
			await act( async () => {
				await showModalAndExit( PLAN_PERSONAL );
			} );
			fireEvent.click( screen.getByText( 'Confirm downgrade' ) );
		};
		const openCheckoutFromRenew = () => {
			Plans.useCurrentPlan.mockImplementation( () => ( {
				planSlug: PLAN_BUSINESS,
				productSlug: PLAN_BUSINESS,
				purchaseId: 99,
			} ) );
			renderWithProvider(
				<PlansFeaturesMain { ...props } siteId={ 123 } intent="plans-upgrade" />
			);
			useGenerateActionHook.mock.calls.at( -1 )[ 0 ].onRenewCurrentPlan();
		};

		beforeEach( () => {
			Plans.useCurrentPlan.mockImplementation( () => ( { planSlug: PLAN_BUSINESS } ) );
			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			vi.restoreAllMocks();
			window.history.replaceState( null, '', '/' );
		} );

		test.each( [
			[
				'downgrade from an expired plan',
				openCheckoutFromDowngrade,
				'/checkout/example.wordpress.com/personal-bundle',
			],
			[ 'Renew with a downgrade scheduled', openCheckoutFromRenew, '/checkout/renew/99' ],
		] )( '%s: carries source from the URL, and omits it when absent', async ( _, open, path ) => {
			const search = '?cancel_to=%2Fplans&source=my-jetpack';
			const stubLocation = ( query ) =>
				window.history.replaceState( null, '', `/setup/plan-upgrade${ query }` );

			stubLocation( search );
			await open();
			expect( browserLocation.assign ).toHaveBeenLastCalledWith(
				`${ path }?cancel_to=%2Fplans&source=my-jetpack`
			);

			cleanup();
			stubLocation( '?cancel_to=%2Fplans' );
			await open();
			expect( browserLocation.assign ).toHaveBeenLastCalledWith( `${ path }?cancel_to=%2Fplans` );
		} );
	} );

	describe( 'when the grid is filtered by a feature', () => {
		const featureProps = {
			hidePlansFeatureComparison: true,
			intent: 'plans-upgrade',
			selectedFeature: 'videopress',
			siteId: 123,
		};
		const mockFeatures = ( status, body ) =>
			nock( 'https://public-api.wordpress.com' )
				.get( '/rest/v1.1/sites/123/features' )
				.query( true )
				.reply( status, body );
		const message = 'We couldn’t load the plans that include this feature.';

		beforeEach( () => {
			Plans.useCurrentPlan.mockImplementation( () => ( { planSlug: PLAN_PERSONAL_MONTHLY } ) );
		} );
		afterEach( () => {
			nock.cleanAll();
			Plans.useCurrentPlan.mockReset();
		} );

		test( 'shows only the plans with the feature', async () => {
			mockFeatures( 200, { active: [], available: { videopress: [ PLAN_BUSINESS ] } } );
			renderWithProvider( <PlansFeaturesMain { ...featureProps } /> );
			expect( await screen.findByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_BUSINESS ] )
			);
			expect( screen.queryByText( message ) ).not.toBeInTheDocument();
		} );

		test( 'offers a retry instead of plans when the request fails', async () => {
			mockFeatures( 500, {} );
			mockFeatures( 500, {} );
			renderWithProvider( <PlansFeaturesMain { ...featureProps } /> );
			expect( await screen.findByText( message, {}, { timeout: 4000 } ) ).toBeVisible();
			expect( screen.queryByTestId( 'visible-plans' ) ).not.toBeInTheDocument();

			mockFeatures( 200, { active: [], available: { videopress: [ PLAN_BUSINESS ] } } );
			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
			expect( await screen.findByTestId( 'visible-plans' ) ).toHaveTextContent(
				JSON.stringify( [ PLAN_BUSINESS ] )
			);
		} );

		test( 'offers every plan on request when no plan lists the feature', async () => {
			mockFeatures( 200, { active: [], available: {} } );
			renderWithProvider( <PlansFeaturesMain { ...featureProps } /> );
			expect( await screen.findByText( message ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();

			await userEvent.click( screen.getByRole( 'button', { name: 'View all plans' } ) );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent( PLAN_PERSONAL );
			expect( screen.getByTestId( 'visible-plans' ) ).toHaveTextContent( PLAN_BUSINESS );
		} );
	} );
} );
