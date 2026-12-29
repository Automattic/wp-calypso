/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { renderHook } from '@testing-library/react';
import { resolveSelect, useSelect } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import { clearSessionStorageQuery } from 'calypso/components/domains/wpcom-domain-search/use-query-handler';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { setSignupCompleteFlowName } from 'calypso/signup/storageUtils';
import { ProcessingResult } from '../../../internals/steps-repository/processing-step/constants';
import onboarding from '../onboarding';

vi.mock( 'calypso/components/domains/wpcom-domain-search/use-query-handler', () => ( {
	clearSessionStorageQuery: vi.fn(),
} ) );

const mockResetOnboardStore = vi.fn();
const mockSetPlanCartItem = vi.fn();
const mockSetProductCartItems = vi.fn();
const mockSetDomainCartItem = vi.fn();
const mockSetDomainCartItems = vi.fn();
const mockSetSiteUrl = vi.fn();

// The product catalog's feature list pulls @wordpress/components in through this, and that
// chain needs a real @wordpress/data, which this file mocks. Only JSX uses these.
vi.mock( '@automattic/components', () => ( {
	MaterialIcon: () => null,
	ExternalLink: () => null,
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		resetOnboardStore: mockResetOnboardStore,
		setDomain: vi.fn(),
		setDomainCartItem: mockSetDomainCartItem,
		setDomainCartItems: mockSetDomainCartItems,
		setHideFreePlan: vi.fn(),
		setPlanCartItem: mockSetPlanCartItem,
		setProductCartItems: mockSetProductCartItems,
		setSignupDomainOrigin: vi.fn(),
		setSiteUrl: mockSetSiteUrl,
	} ),
	useSelect: vi.fn( () => ( {} ) ),
	resolveSelect: vi.fn(),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: vi.fn( () => new URLSearchParams( '' ) ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-flow-locale', () => ( {
	useFlowLocale: vi.fn( () => 'en' ),
} ) );

vi.mock( 'calypso/state', () => ( {
	useSelector: vi.fn(),
	useDispatch: () => vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/tracks', () => ( {
	recordTracksEvent: vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/survicate', () => ( {
	addSurvicate: vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/signup', () => ( {
	SIGNUP_DOMAIN_ORIGIN: {},
} ) );

vi.mock( 'calypso/lib/explat', () => ( {
	loadExperimentAssignment: vi.fn(),
} ) );

const flowState = vi.hoisted( () => ( {
	createdSite: undefined as { siteId: number; siteSlug: string; requestedName: string } | undefined,
} ) );

vi.mock( '../../../internals/state-manager/store', () => ( {
	useFlowState: () => ( {
		get: ( key: string ) => ( key === 'createdSite' ? flowState.createdSite : undefined ),
	} ),
} ) );

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'ONBOARD_STORE',
	SITE_STORE: 'SITE_STORE',
	STEPPER_INTERNAL_STORE: 'STEPPER_INTERNAL_STORE',
} ) );

vi.mock( '@automattic/data-stores', async () => ( {
	// Real add-on constants: the barrel is too heavy for this environment, this file is not.
	AddOns: await vi.importActual< typeof import( '@automattic/data-stores/src/add-ons/constants' ) >(
		'@automattic/data-stores/src/add-ons/constants'
	),
} ) );

vi.mock(
	'calypso/landing/stepper/declarative-flow/internals/hooks/use-purchase-plan-notification',
	() => ( {
		usePurchasePlanNotification: vi.fn( () => ( { setShouldShowNotification: vi.fn() } ) ),
	} )
);

vi.mock( 'calypso/signup/storageUtils', () => ( {
	persistSignupDestination: vi.fn(),
	setSignupCompleteFlowName: vi.fn(),
	setSignupCompleteSlug: vi.fn(),
	clearSignupCompleteSlug: vi.fn(),
	clearSignupCompleteFlowName: vi.fn(),
	clearSignupDestinationCookie: vi.fn(),
	clearSignupCompleteSiteID: vi.fn(),
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	NEW_HOSTED_SITE_FLOW: 'new-hosted-site',
	ONBOARDING_FLOW: 'onboarding',
	SITE_SETUP_FLOW: 'site-setup',
	clearStepPersistedState: vi.fn(),
} ) );

describe( 'onboarding flow side effects', () => {
	const navigate = vi.fn();
	const renderSideEffect = ( currentStepSlug: string | null ) =>
		renderHook( () =>
			// `useSideEffect` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useSideEffect?.call(
				onboarding,
				currentStepSlug as Parameters< NonNullable< typeof onboarding.useSideEffect > >[ 0 ],
				navigate
			)
		);

	beforeEach( () => {
		vi.clearAllMocks();
		sessionStorage.clear();
	} );

	it( 'clears the stored domain-search query when the flow is freshly entered', () => {
		renderSideEffect( null );

		expect( clearSessionStorageQuery ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'preserves the stored domain-search query when navigating back within the flow', () => {
		renderSideEffect( 'domains' );

		expect( clearSessionStorageQuery ).not.toHaveBeenCalled();
	} );

	describe( 'post-checkout hand-off from the site-selected signup flow', () => {
		afterEach( () => {
			window.history.replaceState( null, '', '/' );
		} );

		it( 'drops store state left behind by an earlier onboarding run', () => {
			window.history.replaceState(
				null,
				'',
				'/setup/onboarding/post-checkout-onboarding?siteSlug=example.com&ref=site-selected'
			);

			renderSideEffect( 'post-checkout-onboarding' );

			expect( mockResetOnboardStore ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'keeps the store for an onboarding run returning from its own checkout', () => {
			window.history.replaceState(
				null,
				'',
				'/setup/onboarding/post-checkout-onboarding?siteSlug=example.com'
			);

			renderSideEffect( 'post-checkout-onboarding' );

			expect( mockResetOnboardStore ).not.toHaveBeenCalled();
		} );

		// The ref stays in the URL past post-checkout-onboarding, and a reset there would also
		// clear the pending action that step just set for processing to run.
		it.each( [ 'processing', 'setup-your-site-ai' ] )(
			'keeps the store on %s after the hand-off',
			( step ) => {
				window.history.replaceState(
					null,
					'',
					`/setup/onboarding/${ step }?siteSlug=example.com&ref=site-selected`
				);

				renderSideEffect( step );

				expect( mockResetOnboardStore ).not.toHaveBeenCalled();
			}
		);
	} );
} );

describe( 'onboarding flow step props', () => {
	let stepData: Record< string, unknown > | null;
	let siteUrl: string | undefined;

	const renderStepsProps = ( search: string ) => {
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( search ) );
		( useSelect as Mock ).mockImplementation( ( mapSelect: ( select: unknown ) => unknown ) =>
			mapSelect( ( store: string ) =>
				store === 'STEPPER_INTERNAL_STORE'
					? { getStepData: () => stepData }
					: { getSiteUrl: () => siteUrl, getSelectedDomain: () => undefined }
			)
		);
		return renderHook( () => onboarding.useStepsProps?.call( onboarding ) ).result.current;
	};

	beforeEach( () => {
		stepData = null;
		siteUrl = 'my-site.wordpress.com';
		flowState.createdSite = {
			siteId: 111,
			siteSlug: 'my-site.wordpress.com',
			requestedName: 'my-site.wordpress.com',
		};
	} );

	afterEach( () => {
		flowState.createdSite = undefined;
		( useSelect as Mock ).mockImplementation( () => ( {} ) );
	} );

	it( 'skips the processing completion of a site-selected hand-off, which signup already recorded', () => {
		expect( renderStepsProps( '?siteSlug=example.com&ref=site-selected' ) ).toMatchObject( {
			processing: { skipSignupComplete: true },
		} );
	} );

	it( 'records the processing completion of an onboarding run', () => {
		expect( renderStepsProps( '?siteSlug=example.com' ) ).toMatchObject( {
			processing: { skipSignupComplete: false },
		} );
	} );

	// Trying again runs site creation again, which reuses the site it made and fills its cart.
	it( 'offers to try again after processing failed', () => {
		stepData = { errorReason: 'processing_failed' };

		expect( renderStepsProps( '' )?.error ).toEqual( { showRetry: true } );
	} );

	// Without a name, site creation cannot tell its own site apart and would make a second one.
	it( 'does not offer to try again when the run asked for no site name', () => {
		stepData = { errorReason: 'processing_failed' };
		siteUrl = undefined;

		expect( renderStepsProps( '' )?.error ).toEqual( { showRetry: false } );
	} );

	// Before the site exists, site creation would ask for the same name again, and a name the server
	// refused, such as one already taken, would be refused again.
	it( 'does not offer to try again when the run made no site', () => {
		stepData = { errorReason: 'processing_failed' };
		flowState.createdSite = undefined;

		expect( renderStepsProps( '' )?.error ).toEqual( { showRetry: false } );
	} );

	// The record outlives the run, so a site from an earlier signup in this tab is not this run's.
	it( 'does not offer to try again when the site on record was asked for under another name', () => {
		stepData = { errorReason: 'processing_failed' };
		flowState.createdSite = {
			siteId: 99,
			siteSlug: 'earlier-site.wordpress.com',
			requestedName: 'earlier-site.wordpress.com',
		};

		expect( renderStepsProps( '' )?.error ).toEqual( { showRetry: false } );
	} );

	it( 'does not offer to try again for an error from another step', () => {
		stepData = { errorReason: 'wow_funnel_handoff_failed' };

		expect( renderStepsProps( '' )?.error ).toEqual( { showRetry: false } );
	} );

	// Trying again asks for the refused item again, such as a domain that is no longer available.
	it( 'does not offer to try again when the cart refused an item', () => {
		stepData = { errorReason: 'processing_failed', isCartRejection: true };

		expect( renderStepsProps( '' )?.error ).toEqual( { showRetry: false } );
	} );
} );

describe( 'onboarding flow error step', () => {
	it( 'runs site creation again when the user tries again', async () => {
		const navigate = vi.fn();
		const { result } = renderHook( () =>
			onboarding.useStepNavigation.call(
				onboarding,
				'error' as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
				navigate
			)
		);

		await result.current.submit?.( {
			slug: 'error',
			providedDependencies: { action: 'retry' },
		} as Parameters< NonNullable< typeof result.current.submit > >[ 0 ] );

		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, true );
	} );
} );

describe( 'onboarding flow post-checkout processing', () => {
	const navigate = vi.fn();

	const submitProcessing = async (
		search: string,
		providedDependencies: Record< string, unknown > = {}
	) => {
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( search ) );

		const { result } = renderHook( () =>
			onboarding.useStepNavigation.call(
				onboarding,
				'processing' as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
				navigate
			)
		);

		await result.current.submit?.( {
			slug: 'processing',
			providedDependencies: {
				processingResult: ProcessingResult.SUCCESS,
				siteSlug: 'example.com',
				...providedDependencies,
			},
		} as Parameters< NonNullable< typeof result.current.submit > >[ 0 ] );
	};

	beforeEach( () => {
		vi.clearAllMocks();
		// A site without the Launchpad options lands on My Home.
		( resolveSelect as Mock ).mockReturnValue( { getSite: async () => ( { options: {} } ) } );
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'sends a site-selected purchase with Big Sky to the setup-your-site-ai chooser', async () => {
		await submitProcessing( '?siteSlug=example.com&ref=site-selected', {
			postCheckoutBigSky: true,
		} );

		expect( navigate ).toHaveBeenCalledWith( 'setup-your-site-ai' );
		expect( browserLocation.replace ).not.toHaveBeenCalled();
	} );

	it( 'keeps a site-selected purchase attributed to that flow', async () => {
		await submitProcessing( '?siteSlug=example.com&ref=site-selected' );

		expect( browserLocation.replace ).toHaveBeenCalledWith( '/home/example.com?ref=site-selected' );
		expect( setSignupCompleteFlowName ).toHaveBeenCalledWith( 'site-selected' );
	} );

	it( 'attributes an onboarding purchase to onboarding', async () => {
		await submitProcessing( '?siteSlug=example.com' );

		expect( browserLocation.replace ).toHaveBeenCalledWith( '/home/example.com?ref=onboarding' );
		expect( setSignupCompleteFlowName ).toHaveBeenCalledWith( 'onboarding' );
	} );
} );

describe( 'onboarding flow use-my-domain navigation', () => {
	const submitUseMyDomain = ( providedDependencies: Record< string, unknown >, search = '' ) => {
		const query = new URLSearchParams( search );
		( useQuery as Mock ).mockReturnValue( query );
		( useSelect as Mock ).mockReturnValue(
			query.get( 'blueprint' ) ? { blueprint: query.get( 'blueprint' ) } : {}
		);

		const navigate = vi.fn();
		const { result } = renderHook( () =>
			// `useStepNavigation` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useStepNavigation.call(
				onboarding,
				'use-my-domain' as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
				navigate
			)
		);

		result.current.submit?.( {
			slug: 'use-my-domain',
			providedDependencies,
		} as Parameters< NonNullable< typeof result.current.submit > >[ 0 ] );

		return { navigate };
	};

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	// Regression: the destination must be the bare `use-my-domain` slug. A leading
	// slash makes navigate() pass `/use-my-domain` as the router step param, which
	// doesn't match a step and drops the user back on the domains step.
	it( 'navigates to the use-my-domain step (no leading slash) when a mode and domain are submitted', () => {
		const { navigate } = submitUseMyDomain( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
		} );

		expect( navigate ).toHaveBeenCalledTimes( 1 );
		expect( navigate.mock.calls[ 0 ][ 2 ] ).toBe( false );

		const destination = navigate.mock.calls[ 0 ][ 0 ] as string;
		expect( destination.startsWith( '/' ) ).toBe( false );

		const [ pathname, queryString ] = destination.split( '?' );
		expect( pathname ).toBe( 'use-my-domain' );

		const query = new URLSearchParams( queryString );
		expect( query.get( 'step' ) ).toBe( 'transfer-or-connect' );
		expect( query.get( 'initialQuery' ) ).toBe( 'example.com' );
	} );

	it( 'replaces the history entry when the step asks for it', () => {
		const { navigate } = submitUseMyDomain( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
			replace: true,
		} );

		expect( navigate ).toHaveBeenCalledWith( expect.any( String ), undefined, true );
	} );

	// A connected or transferred domain needs a paid plan. The free-plan shortcut a Simple
	// blueprint build takes after the domain step would send this order to checkout with a
	// domain and no plan, so it still goes through the plans grid.
	it( 'goes to the plans step for a connected domain even on a Simple blueprint build', () => {
		const { navigate } = submitUseMyDomain(
			{ domainCartItem: { product_slug: 'domain_map', meta: 'example.com' } },
			'blueprint=zoom&build_dest=simple'
		);

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
	} );

	it( 'keeps a Playground store on Commerce after a connected domain', () => {
		const { navigate } = submitUseMyDomain(
			{ domainCartItem: { product_slug: 'domain_map', meta: 'example.com' } },
			'intent=woocommerce&playground=abc'
		);

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'ecommerce-bundle' } );
		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
	} );
} );

describe( 'onboarding flow domains navigation', () => {
	const renderDomains = (
		search: string,
		cartPlan?: string,
		domainItem?: Record< string, unknown >,
		extra: Record< string, unknown > = {}
	) => {
		const query = new URLSearchParams( search );
		( useQuery as Mock ).mockReturnValue( query );
		( useSelect as Mock ).mockReturnValue( {
			...( cartPlan ? { planCartItem: { product_slug: cartPlan } } : {} ),
			// The blueprint step stores the slug it verified; the flow reads it from the store.
			...( query.get( 'blueprint' ) ? { blueprint: query.get( 'blueprint' ) } : {} ),
		} );

		const navigate = vi.fn();
		const { result, rerender } = renderHook(
			( step: string ) =>
				onboarding.useStepNavigation(
					step as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
					navigate
				),
			{ initialProps: 'domains' }
		);

		const submit = () =>
			result.current.submit?.( {
				slug: 'domains',
				providedDependencies: { siteUrl: 'example.wordpress.com', domainItem, ...extra },
			} as Parameters< NonNullable< typeof result.current.submit > >[ 0 ] );

		return { navigate, rerender, submit };
	};

	const submitDomains = ( ...args: Parameters< typeof renderDomains > ) => {
		const { navigate, submit } = renderDomains( ...args );
		submit();
		return navigate;
	};

	beforeEach( () => {
		vi.clearAllMocks();
		window.history.replaceState( null, '' );
	} );

	it.each( [ '', 'fr' ] )(
		'counts the same plan again after returning to the signup root /%s',
		( root ) => {
			const { navigate, rerender, submit } = renderDomains(
				'plan=personal-bundle',
				'personal-bundle'
			);
			submit();
			rerender( 'create-site' );
			rerender( 'domains' );
			submit();
			expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
			expect( recordTracksEvent ).toHaveBeenCalledBefore( navigate );

			window.history.pushState( null, '' );
			rerender( root );
			rerender( 'domains' );
			submit();
			expect( recordTracksEvent ).toHaveBeenCalledTimes( 2 );
		}
	);

	it( 'counts a different plan chosen after going back, but skips a repeat', () => {
		submitDomains( 'plan=free_plan' );
		const upgrade = { planCartItem: { product_slug: 'personal-bundle' } };
		submitDomains( 'plan=free_plan', undefined, undefined, upgrade );
		submitDomains( 'plan=free_plan', undefined, undefined, upgrade );
		expect( vi.mocked( recordTracksEvent ).mock.calls.map( ( [ event ] ) => event ) ).toEqual( [
			'calypso_signup_free_plan_select',
			'calypso_signup_plan_select',
		] );
	} );

	// Without this, redirected traffic is asked to pick a plan it already chose.
	it( 'skips the plans step when the URL names a plan already in the cart', () => {
		const navigate = submitDomains( 'plan=personal-bundle', 'personal-bundle' );

		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
	} );

	// A cold step URL never ran the seeding; skipping would hand over a free site.
	it( 'goes to the plans step when the cart does not hold the named plan', () => {
		const navigate = submitDomains( 'plan=personal-bundle' );

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'goes to the plans step when the URL names no plan', () => {
		const navigate = submitDomains( '' );

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
	} );

	// A Simple blueprint build is a free-plan run: the grid has nothing to ask.
	it( 'skips the plans step with an empty cart on a Simple blueprint build', () => {
		const navigate = submitDomains( 'blueprint=zoom&build_dest=simple' );

		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( null );
		expect( mockSetProductCartItems ).toHaveBeenCalledWith( [] );
	} );

	// A connected-domain move needs a paid plan, so the free-plan shortcut must not take it
	// past the plans grid, where the Free plan drops it.
	it( 'goes to the plans step for a connected domain move on a Simple blueprint build', () => {
		const navigate = submitDomains( 'blueprint=zoom&build_dest=simple', undefined, {
			product_slug: 'domain_move_internal',
			meta: 'connected.com',
			extra: { is_connected_domain_move: true },
		} );

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
	} );

	// A preselected Free plan keeps the cart empty, so the plans step has nothing to ask.
	it( 'skips the plans step for a preselected Free plan', () => {
		const navigate = submitDomains( 'plan=free_plan' );

		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_signup_free_plan_select', {
			flow: 'onboarding',
			from_section: 'preselected',
		} );
	} );

	// The paid-domain warning on the domain step can swap Free for a paid plan.
	it( 'takes a plan picked on the domain step to site creation with that plan', () => {
		const navigate = submitDomains(
			'plan=free_plan',
			undefined,
			{ product_slug: 'dotcom_domain', meta: 'example.com' },
			{ planCartItem: { product_slug: 'personal-bundle' } }
		);

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'personal-bundle' } );
		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
		expect( vi.mocked( recordTracksEvent ).mock.calls ).toEqual( [
			[
				'calypso_signup_plan_select',
				{ product_slug: 'personal-bundle', from_section: 'preselected' },
			],
		] );
	} );

	// Free can't keep a connected domain, so the grid has to ask for a paid plan.
	it( 'goes to the plans step for a connected domain move on a preselected Free plan', () => {
		const navigate = submitDomains( 'plan=free_plan', undefined, {
			product_slug: 'domain_move_internal',
			meta: 'connected.com',
			extra: { is_connected_domain_move: true },
		} );

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
	} );

	it( 'clears a previously selected paid plan when the visitor chooses Free after going back', () => {
		const navigate = submitDomains( 'plan=free_plan', 'personal-bundle', undefined, {
			planCartItem: null,
			domainCart: [],
		} );

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( null );
		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
	} );

	it( 'keeps the suggested free address and only the eligible moved domain', () => {
		const registration = { product_slug: 'dotcom_domain', meta: 'new.com' };
		const registeredMove = { product_slug: 'domain_move_internal', meta: 'owned.com' };
		const navigate = submitDomains( 'plan=free_plan', undefined, registeredMove, {
			siteUrl: 'suggested-address',
			domainCart: [ registeredMove, registration ],
			planCartItem: null,
		} );

		expect( mockSetSiteUrl ).toHaveBeenCalledWith( 'suggested-address' );
		expect( mockSetDomainCartItems ).toHaveBeenCalledWith( [ registeredMove ] );
		expect( mockSetDomainCartItem ).toHaveBeenCalledWith( registeredMove );
		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
	} );

	it( 'keeps the whole domain cart when the visitor upgrades', () => {
		const registration = { product_slug: 'dotcom_domain', meta: 'new.com' };
		const registeredMove = { product_slug: 'domain_move_internal', meta: 'owned.com' };
		submitDomains( 'plan=free_plan', undefined, registration, {
			domainCart: [ registration, registeredMove ],
			planCartItem: { product_slug: 'personal-bundle' },
		} );

		expect( mockSetDomainCartItems ).toHaveBeenCalledWith( [ registration, registeredMove ] );
	} );
} );

describe( 'onboarding flow plans navigation', () => {
	const registeredMove = { product_slug: 'domain_move_internal', meta: 'owned.com' };
	const connectedMove = {
		product_slug: 'domain_move_internal',
		meta: 'connected.com',
		extra: { is_connected_domain_move: true },
	};
	const registration = { product_slug: 'dotcom_domain', meta: 'new.com' };

	const submitFreePlan = ( domainCartItems: Record< string, unknown >[] ) => {
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( '' ) );
		( useSelect as Mock ).mockReturnValue( {
			domainCartItem: domainCartItems[ 0 ],
			domainCartItems,
		} );

		const navigate = vi.fn();
		const { result } = renderHook( () =>
			// `useStepNavigation` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useStepNavigation.call(
				onboarding,
				'plans' as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
				navigate
			)
		);

		result.current.submit?.( {
			slug: 'plans',
			providedDependencies: { cartItems: null },
		} as Parameters< NonNullable< typeof result.current.submit > >[ 0 ] );

		return navigate;
	};

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	// The server refuses a connected-domain move without a plan.
	it( 'drops a connected domain move from the cart on the Free plan', () => {
		const navigate = submitFreePlan( [ connectedMove, registration ] );

		// The selected domain follows the cart, so signup analytics still see the registration.
		expect( mockSetDomainCartItem ).toHaveBeenCalledWith( registration );
		expect( mockSetDomainCartItems ).toHaveBeenCalledWith( [ registration ] );
		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
	} );

	it( 'clears the selected domain when a connected domain move was the only item', () => {
		submitFreePlan( [ connectedMove ] );

		expect( mockSetDomainCartItem ).toHaveBeenCalledWith( undefined );
		expect( mockSetDomainCartItems ).toHaveBeenCalledWith( [] );
	} );

	it( 'keeps a registered domain move in the cart on the Free plan', () => {
		submitFreePlan( [ registeredMove ] );

		expect( mockSetDomainCartItem ).not.toHaveBeenCalled();
		expect( mockSetDomainCartItems ).not.toHaveBeenCalled();
	} );

	// The Free plan move dialog names only the moved domain, so checkout must not add a paid one.
	it( 'drops a paid registration next to a registered domain move on the Free plan', () => {
		submitFreePlan( [ registration, registeredMove ] );

		expect( mockSetDomainCartItem ).toHaveBeenCalledWith( registeredMove );
		expect( mockSetDomainCartItems ).toHaveBeenCalledWith( [ registeredMove ] );
	} );

	it( 'keeps a paid registration on the Free plan when no domain move is in the cart', () => {
		submitFreePlan( [ registration ] );

		expect( mockSetDomainCartItem ).not.toHaveBeenCalled();
		expect( mockSetDomainCartItems ).not.toHaveBeenCalled();
	} );
} );

describe( 'onboarding flow plan preselection', () => {
	const enterFlowAt = ( search: string, currentStepSlug: string | null ) => {
		window.history.replaceState( {}, '', `/setup/onboarding${ search }` );

		renderHook( () =>
			// `useSideEffect` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useSideEffect?.call(
				onboarding,
				currentStepSlug as Parameters< NonNullable< typeof onboarding.useSideEffect > >[ 0 ],
				vi.fn()
			)
		);
	};

	beforeEach( () => {
		vi.clearAllMocks();
		sessionStorage.clear();
	} );

	// Entry resets the store. Seed any earlier and the customer arrives at checkout with no
	// plan, because navigation still skips the grid.
	it( 'seeds the cart after the entry reset, not before it', () => {
		enterFlowAt( '?plan=personal-bundle', null );

		expect( mockResetOnboardStore ).toHaveBeenCalled();
		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'personal-bundle' } );
		expect( mockResetOnboardStore.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			mockSetPlanCartItem.mock.invocationCallOrder[ 0 ]
		);
	} );

	// Any plan in the cart sends site creation to checkout.
	it( 'keeps the cart empty for a preselected Free plan', () => {
		enterFlowAt( '?plan=free_plan', null );

		expect( mockResetOnboardStore ).toHaveBeenCalled();
		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
	} );

	it( 'carries a storage add-on into the cart alongside the plan', () => {
		enterFlowAt( '?plan=business-bundle&storage=50gb-storage-add-on', null );

		expect( mockSetProductCartItems ).toHaveBeenCalledWith( [
			expect.objectContaining( { product_slug: 'wordpress_com_1gb_space_addon_yearly' } ),
		] );
	} );

	// `/setup/onboarding` is public and the query rides through the redirect untouched, so
	// this is the only thing stopping a combination that was never purchasable.
	it( 'refuses a storage add-on on a plan that cannot buy one', () => {
		enterFlowAt( '?plan=personal-bundle&storage=50gb-storage-add-on', null );

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'personal-bundle' } );
		expect( mockSetProductCartItems ).not.toHaveBeenCalled();
	} );

	it( 'leaves the cart alone when no plan is named', () => {
		enterFlowAt( '', null );

		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
	} );

	// The route match is unconstrained, so a localized entry hands over the locale where a
	// step slug would be. Read as a step, it leaves the cart unseeded.
	it( 'seeds the cart on a localized entry, where the locale arrives as the step slug', () => {
		enterFlowAt( '/es?plan=personal-bundle', 'es' );

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'personal-bundle' } );
	} );

	it( 'leaves the cart alone on a real step, which is not flow entry', () => {
		enterFlowAt( '/domains?plan=personal-bundle', 'domains' );

		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
	} );

	// The login fallback re-enters a store run at the flow's root.
	it( 'seeds Commerce when a Playground store run re-enters', () => {
		enterFlowAt( '?intent=woocommerce&playground=abc', null );

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'ecommerce-bundle' } );
	} );
} );

describe( 'onboarding flow tracks event props', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	// The consumer keys its effect on object identity, so a new object each render records
	// another signup start.
	it( 'returns a stable object across renders', () => {
		( useQuery as Mock ).mockReturnValue(
			new URLSearchParams( 'plan=personal-bundle&coupon=WC_ABC' )
		);

		const { result, rerender } = renderHook( () =>
			onboarding.useTracksEventProps?.call( onboarding )
		);
		const first = result.current;
		rerender();

		expect( result.current ).toBe( first );
		expect( first?.eventsProperties.calypso_signup_start ).toEqual( {
			preselected_plan: 'personal-bundle',
			coupon: 'WC_ABC',
		} );

		// WordCamp coupon links name no plan.
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( 'coupon=WC_ABC' ) );
		rerender();

		expect( result.current?.eventsProperties.calypso_signup_start ).toEqual( {
			coupon: 'WC_ABC',
		} );
	} );

	// Without this, signups from a folded legacy flow count as plain onboarding.
	it( 'reports the legacy flow a link came from', () => {
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( 'flow=import' ) );

		const { result } = renderHook( () => onboarding.useTracksEventProps?.call( onboarding ) );

		expect( result.current?.eventsProperties.calypso_signup_start ).toEqual( {
			from_flow: 'import',
		} );
	} );

	// The Playground adds its ID to the URL once it boots; a change here records a second start.
	it.each( [ '', '&plan=personal-bundle&storage=50gb-storage-add-on' ] )(
		'reports Commerce for a store from the Playground step on (%s)',
		( extraQuery ) => {
			window.history.replaceState( null, '', '/setup/onboarding/playground' );
			( useQuery as Mock ).mockReturnValue(
				new URLSearchParams( `intent=woocommerce${ extraQuery }` )
			);

			const { result, rerender } = renderHook( () =>
				onboarding.useTracksEventProps?.call( onboarding )
			);
			const first = result.current;

			( useQuery as Mock ).mockReturnValue(
				new URLSearchParams( `intent=woocommerce${ extraQuery }&playground=abc` )
			);
			rerender();

			window.history.replaceState( null, '', '/setup/onboarding/domains' );
			rerender();

			expect( result.current ).toBe( first );
			expect( first?.eventsProperties.calypso_signup_start ).toEqual( {
				preselected_plan: 'ecommerce-bundle',
			} );

			window.history.replaceState( null, '', '/' );
		}
	);

	// Elsewhere the WooCommerce intent only styles the plans grid.
	it( 'reports the plan of a WooCommerce intent link without a Playground', () => {
		window.history.replaceState( null, '', '/setup/onboarding' );
		( useQuery as Mock ).mockReturnValue(
			new URLSearchParams( 'intent=woocommerce&plan=personal-bundle' )
		);

		const { result } = renderHook( () => onboarding.useTracksEventProps?.call( onboarding ) );

		expect( result.current?.eventsProperties.calypso_signup_start ).toEqual( {
			preselected_plan: 'personal-bundle',
		} );

		window.history.replaceState( null, '', '/' );
	} );
} );

describe( 'onboarding flow plans-page experiment enrolment', () => {
	const enterFlowAt = ( search: string ) => {
		window.history.replaceState( {}, '', `/setup/onboarding${ search }` );

		renderHook( () =>
			// `useSideEffect` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useSideEffect?.call(
				onboarding,
				'' as Parameters< NonNullable< typeof onboarding.useSideEffect > >[ 0 ],
				vi.fn()
			)
		);
	};

	beforeEach( () => {
		vi.clearAllMocks();
		sessionStorage.clear();
	} );

	// A preselected plan skips the grid, so enrolling puts someone in a plans-page test they
	// never see and dilutes it for everyone who does.
	it( 'does not enrol a visit that skips the plans step', () => {
		enterFlowAt( '?plan=personal-bundle' );

		expect( loadExperimentAssignment ).not.toHaveBeenCalled();
	} );

	// The store's ID reaches the URL only once the Playground boots, after this runs.
	it( 'does not enrol a WooCommerce Playground store', () => {
		enterFlowAt( '/playground?intent=woocommerce' );

		expect( loadExperimentAssignment ).not.toHaveBeenCalled();
	} );

	it( 'enrols an ordinary visit', () => {
		enterFlowAt( '' );

		expect( loadExperimentAssignment ).toHaveBeenCalledWith(
			'calypso_plans_page_visual_separation_2025_09_v2'
		);
	} );
} );

describe( 'onboarding flow playground navigation', () => {
	const renderFlowAt = ( step: string, search: string ) => {
		window.history.replaceState( null, '', `/setup/onboarding/${ step }${ search }` );
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( search ) );
		( useSelect as Mock ).mockReturnValue( {} );

		const navigate = vi.fn();
		const { result } = renderHook( () =>
			// `useStepNavigation` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useStepNavigation.call(
				onboarding,
				step as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
				navigate
			)
		);

		return { navigate, submit: result.current.submit };
	};

	const submitPlayground = ( search: string ) => {
		const { navigate, submit } = renderFlowAt( 'playground', search );

		submit?.( {
			slug: 'playground',
			providedDependencies: {},
		} as Parameters< NonNullable< typeof submit > >[ 0 ] );

		return navigate;
	};

	const submitDomains = ( search: string ) => {
		const { navigate, submit } = renderFlowAt( 'domains', search );

		submit?.( {
			slug: 'domains',
			providedDependencies: { siteUrl: 'example.wordpress.com' },
		} as Parameters< NonNullable< typeof submit > >[ 0 ] );

		return navigate;
	};

	beforeEach( () => {
		vi.clearAllMocks();
		sessionStorage.clear();
	} );

	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	// The domain step's progress counts the plans step only while the cart lacks the plan.
	it( 'sends a store to the domains step with Commerce in the cart', () => {
		const navigate = submitPlayground( '?intent=woocommerce&playground=abc' );

		expect( navigate ).toHaveBeenCalledWith(
			'domains?back_to=%2Fsetup%2Fonboarding%2Fplayground%3Fintent%3Dwoocommerce%26playground%3Dabc'
		);
		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'ecommerce-bundle' } );
		expect( mockSetProductCartItems ).toHaveBeenCalledWith( [] );
	} );

	it( 'goes to the domains step without Commerce when the WooCommerce intent is missing', () => {
		const navigate = submitPlayground( '?playground=abc' );

		expect( navigate ).toHaveBeenCalledWith(
			'domains?back_to=%2Fsetup%2Fonboarding%2Fplayground%3Fplayground%3Dabc'
		);
		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
	} );

	// The import needs a plan that runs Woo. Seeded again for a run continued in another tab.
	it( 'puts Commerce in the cart for a store and skips the plans step', () => {
		const navigate = submitDomains( '?intent=woocommerce&playground=abc' );

		expect( mockSetPlanCartItem ).toHaveBeenCalledWith( { product_slug: 'ecommerce-bundle' } );
		expect( mockSetProductCartItems ).toHaveBeenCalledWith( [] );
		expect( setSignupCompleteFlowName ).toHaveBeenCalledWith( 'onboarding' );
		expect( navigate ).toHaveBeenCalledWith( 'create-site', undefined, false );
	} );

	it( 'shows the plans step to a Playground site without the WooCommerce intent', () => {
		const navigate = submitDomains( '?playground=abc' );

		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
		expect( navigate ).toHaveBeenCalledWith( 'plans' );
	} );

	// Other entries also use `intent=woocommerce`; only a Playground store buys Commerce here.
	it( 'shows the plans step for the WooCommerce intent without a Playground', () => {
		const navigate = submitDomains( '?intent=woocommerce' );

		expect( mockSetPlanCartItem ).not.toHaveBeenCalled();
		expect( navigate ).toHaveBeenCalledWith( 'plans' );
	} );
} );

describe( 'onboarding flow zoom navigation', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	const submitZoom = ( search: string ) => {
		window.history.replaceState( null, '', `/setup/onboarding/zoom${ search }` );
		( useQuery as Mock ).mockReturnValue( new URLSearchParams( search ) );
		( useSelect as Mock ).mockReturnValue( {} );

		const navigate = vi.fn();
		const { result } = renderHook( () =>
			// `useStepNavigation` reads `this.name`, so it must be invoked bound to the flow.
			onboarding.useStepNavigation.call(
				onboarding,
				'zoom' as Parameters< typeof onboarding.useStepNavigation >[ 0 ],
				navigate
			)
		);

		result.current.submit?.( {
			slug: 'zoom',
			providedDependencies: {},
		} as Parameters< NonNullable< typeof result.current.submit > >[ 0 ] );

		return navigate;
	};

	const stepQuery = ( navigate: Mock ) =>
		Object.fromEntries( new URLSearchParams( navigate.mock.calls[ 0 ][ 0 ].split( '?' )[ 1 ] ) );

	// The partner link usually names only the booking URL; the step then stands for a Simple build
	// of the Zoom blueprint with a title the interview need not ask for. Replaced in history: Back
	// from the blueprint step onto it would only forward again.
	it( 'forwards to the blueprint step with the Zoom defaults, in place', () => {
		const navigate = submitZoom( '?zoom_booking_url=https%3A%2F%2Fscheduler.zoom.us%2Fjane' );

		expect( navigate ).toHaveBeenCalledWith(
			expect.stringMatching( /^blueprint\?/ ),
			undefined,
			true
		);
		// The stepper's navigate merges the current query in, so only what it adds is here.
		expect( stepQuery( navigate ) ).toEqual( {
			blueprint: 'cards',
			build_dest: 'simple',
			site_title: 'My Booking Site',
		} );
	} );

	// The step query wins the stepper's merge, so whatever the link names must not be overwritten
	// with the defaults here. An empty value counts as not named.
	it( 'keeps the blueprint, build destination and title the link names', () => {
		const navigate = submitZoom( '?blueprint=zoom&build_dest=wow&site_title=Jane+Coaching' );

		expect( stepQuery( navigate ) ).toEqual( {} );
	} );

	it( 'fills in a param the link names but leaves empty', () => {
		const navigate = submitZoom( '?blueprint=zoom&site_title=' );

		expect( stepQuery( navigate ) ).toEqual( {
			build_dest: 'simple',
			site_title: 'My Booking Site',
		} );
	} );
} );
