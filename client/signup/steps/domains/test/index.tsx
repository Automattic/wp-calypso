/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { type Mock, vi } from 'vitest';
import { WPCOMDomainSearch } from 'calypso/components/domains/wpcom-domain-search';
import { recordUseYourDomainButtonClick } from 'calypso/components/domains/wpcom-domain-search/analytics';
import { useQueryHandler } from 'calypso/components/domains/wpcom-domain-search/use-query-handler';
import StepWrapper from 'calypso/signup/step-wrapper';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import DomainSearchStep from '../';
import { useDomainSignupCheckout } from '../use-domain-signup-checkout';

vi.mock( 'calypso/signup/step-wrapper', () => ( {
	default: vi.fn( ( props: { stepContent?: React.ReactNode } ) => props.stepContent ?? null ),
} ) );
vi.mock( 'calypso/components/domains/wpcom-domain-search', () => ( {
	WPCOMDomainSearch: vi.fn().mockReturnValue( null ),
} ) );
vi.mock( 'calypso/components/domains/wpcom-domain-search/analytics', async () => ( {
	...( await vi.importActual<
		typeof import( 'calypso/components/domains/wpcom-domain-search/analytics' )
	>( 'calypso/components/domains/wpcom-domain-search/analytics' ) ),
	recordUseYourDomainButtonClick: vi.fn( () => ( { type: 'TEST_USE_YOUR_DOMAIN_CLICK' } ) ),
} ) );
vi.mock( '../use-domain-signup-checkout', () => ( {
	useDomainSignupCheckout: vi.fn( () => () => false ),
} ) );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/components/domains/wpcom-domain-search/use-query-handler', () => {
	const handler = { query: '', setQuery: vi.fn(), clearQuery: vi.fn(), resetQuery: vi.fn() };
	return { useQueryHandler: vi.fn( () => handler ) };
} );

const mockWPCOMDomainSearch = WPCOMDomainSearch as Mock;
const mockUseQueryHandler = useQueryHandler as Mock;
const mockQueryHandler = mockUseQueryHandler() as {
	query: string;
	clearQuery: Mock;
	resetQuery: Mock;
};
const mockStepWrapper = StepWrapper as unknown as Mock;

const domainItem = { meta: 'example.com', product_slug: 'domain_reg' };

const baseProps = {
	flowName: 'domain',
	stepName: 'domain-only',
	stepSectionName: null,
	goToStep: vi.fn(),
	goToNextStep: vi.fn(),
	submitSignupStep: vi.fn(),
	queryObject: {} as Record< string, string | undefined >,
	locale: 'en',
	previousStepName: null,
};

function renderStep( props = baseProps, options = {} ) {
	mockWPCOMDomainSearch.mockClear();
	mockUseQueryHandler.mockClear();
	mockQueryHandler.clearQuery.mockClear();
	mockQueryHandler.resetQuery.mockClear();
	renderWithProvider( <DomainSearchStep { ...props } />, options );
	return mockWPCOMDomainSearch.mock.calls[ 0 ][ 0 ].events;
}

const LOGGED_IN_STATE = { currentUser: { id: 12345 } };

describe( 'DomainSearchStep — single-page signup', () => {
	const mockUseDomainSignupCheckout = useDomainSignupCheckout as Mock;

	beforeEach( () => {
		vi.clearAllMocks();
		mockWPCOMDomainSearch.mockReturnValue( null );
		enable( 'checkout/single-page-signup-domains' );
	} );

	afterEach( () => {
		disable( 'checkout/single-page-signup-domains' );
		mockUseDomainSignupCheckout.mockImplementation( () => () => false );
	} );

	const isOffered = ( props: Partial< typeof baseProps > = {}, renderOptions = {} ) => {
		renderStep( { ...baseProps, ...props }, renderOptions );
		const { hideViewCartButton } = mockWPCOMDomainSearch.mock.calls[ 0 ][ 0 ].config;
		const options = mockUseDomainSignupCheckout.mock.calls.at( -1 )?.[ 0 ];
		const opensCheckout = options?.isEnabled && ! options.isLoggedIn;
		// The button goes only where Continue opens the new checkout.
		expect( hideViewCartButton ).toBe( opensCheckout );
		return opensCheckout;
	};

	it( 'is offered in the domain-only flow, behind its flag', () => {
		expect( isOffered() ).toBe( true );
		disable( 'checkout/single-page-signup-domains' );
		expect( isOffered() ).toBe( false );
	} );

	it.each( [
		[ 'another flow', { flowName: 'onboarding' } ],
		[ 'Gravatar’s domain flow', { flowName: 'domain-for-gravatar' } ],
		[ 'a site’s search', { queryObject: { siteSlug: 'example.wordpress.com' } } ],
		[ 'a site’s search by ID', { queryObject: { siteId: '123' } } ],
		[ 'the dashboard’s search', { queryObject: { dashboard: 'v2' } } ],
	] )( 'is not offered in %s', ( _, props ) => {
		expect( isOffered( props ) ).toBe( false );
	} );

	it( 'is not offered to signed-in buyers', () => {
		expect( isOffered( {}, { initialState: LOGGED_IN_STATE } ) ).toBe( false );
	} );

	it( 'skips the signup steps when checkout takes the domains', () => {
		const openCheckout = vi.fn( () => true );
		mockUseDomainSignupCheckout.mockReturnValue( openCheckout );
		const submitSignupStep = vi.fn();
		const goToStep = vi.fn();

		renderStep( { ...baseProps, submitSignupStep, goToStep } ).onContinue( [ domainItem ] );

		expect( openCheckout ).toHaveBeenCalledWith( [ domainItem ] );
		expect( submitSignupStep ).not.toHaveBeenCalled();
		expect( goToStep ).not.toHaveBeenCalled();
	} );
} );

describe( 'DomainSearchStep — skip card for full domain searches', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockWPCOMDomainSearch.mockReturnValue( null );
	} );

	it.each( [
		[ 'shown to a signed-out user', { id: null, user: null }, true ],
		[ 'shown to a user with no sites', { id: 1, user: { ID: 1, site_count: 0 } }, true ],
		[ 'hidden from a user with a site', { id: 1, user: { ID: 1, site_count: 1 } }, false ],
	] )( 'is %s', ( _, currentUser, expected ) => {
		renderStep( { ...baseProps, flowName: 'onboarding' }, { initialState: { currentUser } } );

		expect( mockWPCOMDomainSearch.mock.calls[ 0 ][ 0 ].config.showSkipSuggestionForFqdn ).toBe(
			expected
		);
	} );
} );

describe( 'DomainSearchStep — domain-only checkout simplification', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockWPCOMDomainSearch.mockReturnValue( null );
	} );

	it( 'auto-submits the skipped steps and routes logged-out users to the account step', () => {
		const submitSignupStep = vi.fn();
		const goToStep = vi.fn();
		const goToNextStep = vi.fn();
		const events = renderStep( { ...baseProps, submitSignupStep, goToStep, goToNextStep } );

		events.onContinue( [ domainItem ] );

		// 4 total: domain-only step + 3 skipped steps
		expect( submitSignupStep ).toHaveBeenCalledTimes( 4 );
		expect( submitSignupStep ).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining( {
				stepName: 'domain-only',
				domainItem,
				isPurchasingItem: true,
				siteUrl: 'example.com',
			} ),
			expect.objectContaining( {
				domainItem,
				siteUrl: 'example.com',
			} )
		);
		expect( submitSignupStep ).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining( { stepName: 'site-or-domain', designType: 'domain' } ),
			expect.objectContaining( { designType: 'domain' } )
		);
		expect( submitSignupStep ).toHaveBeenNthCalledWith(
			3,
			expect.objectContaining( { stepName: 'site-picker', wasSkipped: true } ),
			expect.objectContaining( { themeSlugWithRepo: 'pub/twentysixteen' } )
		);
		expect( submitSignupStep ).toHaveBeenNthCalledWith(
			4,
			expect.objectContaining( { stepName: 'plans-site-selected', wasSkipped: true } ),
			expect.objectContaining( { cartItems: null } )
		);
		// Logged out: jump to the account step instead of the skipped site-or-domain step.
		expect( goToStep ).toHaveBeenCalledTimes( 1 );
		expect( goToStep ).toHaveBeenCalledWith( expect.stringMatching( /^user/ ) );
		expect( goToNextStep ).not.toHaveBeenCalled();
	} );

	it( 'skips straight to checkout for logged-in users in the domain flow', () => {
		const submitSignupStep = vi.fn();
		const goToStep = vi.fn();
		const goToNextStep = vi.fn();
		const events = renderStep(
			{ ...baseProps, submitSignupStep, goToStep, goToNextStep },
			{ initialState: LOGGED_IN_STATE }
		);

		events.onContinue( [ domainItem ] );

		// Same auto-submitted steps, but no account step remains, so proceed to checkout.
		expect( submitSignupStep ).toHaveBeenCalledTimes( 4 );
		expect( goToNextStep ).toHaveBeenCalledTimes( 1 );
		expect( goToStep ).not.toHaveBeenCalled();
	} );

	it( 'submits the domain step and does not skip steps in a non-domain flow', () => {
		const submitSignupStep = vi.fn();
		const goToNextStep = vi.fn();
		const events = renderStep( {
			...baseProps,
			flowName: 'onboarding',
			submitSignupStep,
			goToNextStep,
		} );

		events.onContinue( [ domainItem ] );

		expect( submitSignupStep ).toHaveBeenCalledTimes( 1 );
		expect( submitSignupStep ).toHaveBeenCalledWith(
			expect.objectContaining( {
				stepName: 'domain-only',
				domainItem,
				isPurchasingItem: true,
				siteUrl: 'example.com',
			} ),
			expect.objectContaining( {
				domainItem,
				siteUrl: 'example.com',
			} )
		);
		expect( goToNextStep ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'DomainSearchStep — Name Pulse search', () => {
	beforeEach( () => {
		mockWPCOMDomainSearch.mockReturnValue( null );
	} );

	const namePulseWiring = ( events: { onQueryClear: () => void } ) => {
		events.onQueryClear();

		return {
			showNamePulseSearch: mockWPCOMDomainSearch.mock.calls[ 0 ][ 0 ].config.showNamePulseSearch,
			persistQuery: mockUseQueryHandler.mock.calls[ 0 ][ 0 ].persistQuery,
			clearedWith: mockQueryHandler.resetQuery.mock.calls.length ? 'resetQuery' : 'clearQuery',
		};
	};

	it( 'enables it for the domain-only flow: no persisted query, clearing resets', () => {
		expect( namePulseWiring( renderStep() ) ).toEqual( {
			showNamePulseSearch: true,
			persistQuery: false,
			clearedWith: 'resetQuery',
		} );
	} );

	it( 'keeps it off for other flows', () => {
		expect( namePulseWiring( renderStep( { ...baseProps, flowName: 'onboarding' } ) ) ).toEqual( {
			showNamePulseSearch: false,
			persistQuery: true,
			clearedWith: 'clearQuery',
		} );
	} );

	it( 'seeds the search from ?new= so Name Pulse can restore it after a refresh', () => {
		renderStep( { ...baseProps, queryObject: { new: 'coffeeshop' } } );

		expect( mockUseQueryHandler.mock.calls[ 0 ][ 0 ].initialQuery ).toBe( 'coffeeshop' );
	} );

	it( 'shows the free-first-year promo in the domain-only flow', () => {
		renderStep();

		expect( mockWPCOMDomainSearch.mock.calls[ 0 ][ 0 ].slots.BeforeResults() ).not.toBeNull();
	} );
} );

describe( 'DomainSearchStep — "Use a domain I already own" header link', () => {
	const clickHeaderLink = async ( flowName: string ) => {
		mockQueryHandler.query = 'coffeeshop';
		renderStep( { ...baseProps, flowName } );
		mockQueryHandler.query = '';

		const [ [ { customizedActionButtons } ] ] = mockStepWrapper.mock.calls.slice( -1 );
		render( customizedActionButtons );
		await userEvent.click( screen.getByRole( 'button', { name: 'Use a domain I already own' } ) );
	};

	beforeEach( () => {
		vi.clearAllMocks();
		mockWPCOMDomainSearch.mockReturnValue( null );
	} );

	it( 'records the click in the domain-only flow', async () => {
		await clickHeaderLink( 'domain' );

		expect( recordUseYourDomainButtonClick ).toHaveBeenCalledWith(
			'domain-first',
			'header',
			'domain'
		);
		expect( page ).toHaveBeenCalledWith(
			expect.stringContaining( '/setup/domain-transfer/intro' )
		);
	} );

	it( 'records nothing new in other flows', async () => {
		await clickHeaderLink( 'onboarding' );

		expect( recordUseYourDomainButtonClick ).not.toHaveBeenCalled();
		expect( page ).toHaveBeenCalled();
	} );
} );

describe( 'DomainSearchStep — Back button back_to', () => {
	const onboardingProps = {
		...baseProps,
		flowName: 'onboarding',
		stepName: 'domains',
	};

	const renderWithBackTo = ( backTo: string ) => {
		window.history.replaceState(
			{},
			'',
			`/start/onboarding/domains?back_to=${ encodeURIComponent( backTo ) }`
		);
		mockStepWrapper.mockClear();
		renderWithProvider( <DomainSearchStep { ...onboardingProps } />, {
			initialState: { currentUser: { id: 12345 } },
		} );
		return mockStepWrapper.mock.calls.at( -1 )?.[ 0 ];
	};

	beforeEach( () => {
		vi.clearAllMocks();
		mockWPCOMDomainSearch.mockReturnValue( null );
	} );

	afterAll( () => {
		window.history.replaceState( {}, '', '/' );
	} );

	it( 'returns to a relative back_to', () => {
		const props = renderWithBackTo( '/sites/example.wordpress.com/settings' );

		expect( props?.backUrl ).toBe( '/sites/example.wordpress.com/settings' );
		expect( props?.backLabelText ).toBe( 'Back' );
	} );

	it( 'returns to a back_to on a dashboard origin', () => {
		const props = renderWithBackTo( 'https://my.wordpress.com/sites' );

		expect( props?.backUrl ).toBe( 'https://my.wordpress.com/sites' );
		expect( props?.backLabelText ).toBe( 'Back' );
	} );

	it( 'ignores a back_to on any other host', () => {
		const props = renderWithBackTo( 'https://evil.example/wp-admin/tools.php' );

		expect( props?.backUrl ).not.toContain( 'evil.example' );
		expect( props?.backLabelText ).toBe( 'Back to sites' );
	} );

	it( 'ignores a back_to whose host only starts with a dashboard origin', () => {
		const props = renderWithBackTo( 'https://my.wordpress.com.evil.example/' );

		expect( props?.backUrl ).not.toContain( 'evil.example' );
		expect( props?.backLabelText ).toBe( 'Back to sites' );
	} );
} );
