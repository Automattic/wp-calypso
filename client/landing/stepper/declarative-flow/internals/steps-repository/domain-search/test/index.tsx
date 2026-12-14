/**
 * @vitest-environment jsdom
 */
import { DomainAvailabilityStatus } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import {
	AI_SITE_BUILDER_ONBOARDING_FLOW,
	DOMAIN_FLOW,
	LAUNCH_SITE_FLOW,
	ONBOARDING_FLOW,
} from '@automattic/onboarding';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSite } from '../../../../../hooks/use-site';
import { renderStep } from '../../test/helpers';
import DomainSearchStep from '../index';
import { useDomainSearchSkipStepExperiment } from '../skip-step-experiment';
import type { ReactNode } from 'react';

vi.mock( '../../../../../hooks/use-site', () => ( { useSite: vi.fn() } ) );
vi.mock( '@automattic/calypso-config', async () => {
	const actual = await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
		'@automattic/calypso-config'
	);
	const config = Object.assign( vi.fn( actual.default ), actual.default, {
		isEnabled: vi.fn( actual.isEnabled ),
	} );
	return { ...actual, default: config, isEnabled: config.isEnabled };
} );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../results-experiment', () => ( {
	useDomainSearchResultsExperiment: () => ( { isLoading: false, variation: 'control' } ),
} ) );

vi.mock( '../skip-step-experiment', () => ( {
	useDomainSearchSkipStepExperiment: vi.fn( () => false ),
} ) );

vi.mock( 'calypso/components/domains/wpcom-domain-search', () => ( {
	WPCOMDomainSearch: ( {
		isFirstDomainFreeForFirstYear,
		config,
		query,
		slots,
		events,
	}: {
		isFirstDomainFreeForFirstYear: boolean;
		config: { showNamePulseSearch?: boolean };
		query?: string;
		slots: {
			BeforeResults: () => ReactNode;
			BeforeFullCartItems: () => ReactNode;
			AfterInitialSearchForm?: () => ReactNode;
		};
		events: {
			onSearchNoticeSkipClick?: ( domainName: string, status: DomainAvailabilityStatus ) => void;
		};
	} ) => (
		<div>
			{ isFirstDomainFreeForFirstYear && <span>first year free pricing</span> }
			<span>{ config.showNamePulseSearch ? 'name pulse results' : 'classic results' }</span>
			{ /* Like the real initial state, the slot only renders before a search. */ }
			{ ! query && slots.AfterInitialSearchForm && <slots.AfterInitialSearchForm /> }
			<slots.BeforeResults />
			<slots.BeforeFullCartItems />
			{ events.onSearchNoticeSkipClick && (
				<button
					onClick={ () =>
						events.onSearchNoticeSkipClick?.(
							'taken.com',
							'mapped_domain' as DomainAvailabilityStatus
						)
					}
				>
					notice skip
				</button>
			) }
		</div>
	),
} ) );

vi.mock( 'calypso/components/domains/wpcom-domain-search/free-domain-for-a-year-promo', () => ( {
	FreeDomainForAYearPromo: ( { textOnly }: { textOnly?: boolean } ) => (
		<span>{ textOnly ? 'promo text' : 'promo banner' }</span>
	),
} ) );

const site = { ID: 123, slug: 'example.wordpress.com', URL: 'https://example.wordpress.com' };

const renderDomainSearch = (
	flow: string,
	{ query = '', siteCount = 3 }: { query?: string; siteCount?: number } = {}
) =>
	renderStep(
		<DomainSearchStep
			flow={ flow }
			stepName="domains"
			navigation={ { submit: vi.fn(), goBack: vi.fn() } }
		/>,
		{
			initialEntry: `/domains?siteSlug=example.wordpress.com${ query }`,
			initialState: { currentUser: { id: 1, user: { ID: 1, site_count: siteCount } } },
		}
	);

describe( 'DomainSearchStep free domain promo', () => {
	beforeEach( () => {
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
	} );

	it( 'shows the promo for an existing site in the launch-site flow, without first-year-free pricing', () => {
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'promo banner' ) ).toBeVisible();
		expect( screen.getByText( 'promo text' ) ).toBeVisible();
		expect( screen.queryByText( 'first year free pricing' ) ).not.toBeInTheDocument();
	} );

	it( 'hides the promo for an existing site in other flows', () => {
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.queryByText( 'promo banner' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'promo text' ) ).not.toBeInTheDocument();
	} );
} );

describe( 'DomainSearchStep Name Pulse flag', () => {
	let actualIsEnabled: typeof isEnabled;
	beforeAll( async () => {
		( { isEnabled: actualIsEnabled } = await vi.importActual<
			typeof import( '@automattic/calypso-config' )
		>( '@automattic/calypso-config' ) );
	} );
	const setFlag = ( on: boolean ) =>
		vi
			.mocked( isEnabled )
			.mockImplementation( ( name: string ) =>
				name === 'domain-search/name-pulse-onboarding' ? on : actualIsEnabled( name )
			);

	beforeEach( () => {
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
	} );

	afterEach( () => {
		vi.mocked( isEnabled ).mockImplementation( actualIsEnabled );
	} );

	it( 'keeps the classic results in onboarding while the flag is off', () => {
		setFlag( false );
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.getByText( 'classic results' ) ).toBeVisible();
	} );

	it( 'shows Name Pulse in onboarding when the flag is on', () => {
		setFlag( true );
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.getByText( 'name pulse results' ) ).toBeVisible();
	} );

	it( 'keeps the classic results in other flows when the flag is on', () => {
		setFlag( true );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'classic results' ) ).toBeVisible();
	} );
} );

describe( 'DomainSearchStep back button', () => {
	beforeEach( () => {
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
	} );

	it( 'ignores `source` in the launch-site flow and goes back to sites', () => {
		renderDomainSearch( LAUNCH_SITE_FLOW, { query: '&source=my-home' } );

		expect( screen.getByRole( 'link', { name: 'Back to sites' } ) ).toHaveAttribute(
			'href',
			dashboardLink( '/sites' )
		);
	} );

	it( 'goes back to My Home in the launch-site flow when the user has one site', () => {
		renderDomainSearch( LAUNCH_SITE_FLOW, { query: '&source=site', siteCount: 1 } );

		expect( screen.getByRole( 'link', { name: 'Back to My Home' } ) ).toHaveAttribute(
			'href',
			'/home'
		);
	} );

	it( 'follows a safe back_to in the launch-site flow', () => {
		renderDomainSearch( LAUNCH_SITE_FLOW, {
			query: '&source=my-home&back_to=%2Fhome%2Fexample.wordpress.com',
		} );

		expect( screen.getByRole( 'link', { name: 'Back' } ) ).toHaveAttribute(
			'href',
			'/home/example.wordpress.com'
		);
	} );

	it( 'follows a back_to on the site being launched', () => {
		const backTo = `${ site.URL }/wp-admin/options-reading.php`;

		renderDomainSearch( LAUNCH_SITE_FLOW, {
			query: `&back_to=${ encodeURIComponent( backTo ) }`,
		} );

		expect( screen.getByRole( 'link', { name: 'Back' } ) ).toHaveAttribute( 'href', backTo );
	} );

	it( 'ignores a back_to on a host that only starts with a dashboard origin', () => {
		renderDomainSearch( LAUNCH_SITE_FLOW, {
			query: '&back_to=https%3A%2F%2Fmy.wordpress.com.evil.example%2F',
		} );

		expect( screen.getByRole( 'link', { name: 'Back to sites' } ) ).toHaveAttribute(
			'href',
			dashboardLink( '/sites' )
		);
	} );

	it( 'keeps honoring `source` in other flows', () => {
		renderDomainSearch( DOMAIN_FLOW, { query: '&source=my-home' } );

		expect( screen.getByRole( 'link', { name: 'Back to My Home' } ) ).toHaveAttribute(
			'href',
			'/home/example.wordpress.com'
		);
	} );
} );

describe( 'DomainSearchStep notice skip link', () => {
	beforeEach( () => {
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it( 'records a Tracks event when the notice skip link is clicked in the onboarding flow', async () => {
		renderDomainSearch( ONBOARDING_FLOW );

		await userEvent.click( screen.getByRole( 'button', { name: 'notice skip' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_domain_search_notice_skip_click', {
			section: 'signup',
			flow_name: ONBOARDING_FLOW,
			domain: 'taken.com',
			availability_status: DomainAvailabilityStatus.MAPPED,
		} );
	} );

	it.each( [ AI_SITE_BUILDER_ONBOARDING_FLOW, DOMAIN_FLOW, LAUNCH_SITE_FLOW ] )(
		'does not offer the notice skip link in the %s flow',
		( flow ) => {
			renderDomainSearch( flow );

			expect( screen.queryByRole( 'button', { name: 'notice skip' } ) ).not.toBeInTheDocument();
		}
	);
} );

describe( 'DomainSearchStep skip-step experiment', () => {
	const renderOnboarding = ( query = '' ) => {
		const submit = vi.fn();
		renderStep(
			<DomainSearchStep
				flow={ ONBOARDING_FLOW }
				stepName="domains"
				navigation={ { submit, goBack: vi.fn() } }
			/>,
			{
				initialEntry: `/domains${ query }`,
				initialState: { currentUser: { id: 1, user: { ID: 1, site_count: 3 } } },
			}
		);
		return submit;
	};

	beforeEach( () => {
		window.sessionStorage.clear();
		vi.mocked( useSite ).mockReturnValue( null );
	} );

	afterEach( () => {
		vi.mocked( useDomainSearchSkipStepExperiment ).mockReturnValue( false );
	} );

	it( 'skips to choosing a domain later from the empty state in the treatment', async () => {
		vi.mocked( useDomainSearchSkipStepExperiment ).mockReturnValue( true );
		const submit = renderOnboarding();

		await userEvent.click(
			screen.getByRole( 'button', {
				name: 'Start building now with a free .wordpress.com address',
			} )
		);

		expect( submit ).toHaveBeenCalledWith(
			expect.objectContaining( {
				domainCart: [],
				suggestion: undefined,
				signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.CHOOSE_LATER,
			} )
		);
	} );

	it( 'hides the skip button once there is a search query', () => {
		vi.mocked( useDomainSearchSkipStepExperiment ).mockReturnValue( true );
		renderOnboarding( '?new=example' );

		expect(
			screen.queryByRole( 'button', {
				name: 'Start building now with a free .wordpress.com address',
			} )
		).not.toBeInTheDocument();
	} );

	it( 'does not offer the skip button in control', () => {
		renderOnboarding();

		expect(
			screen.queryByRole( 'button', {
				name: 'Start building now with a free .wordpress.com address',
			} )
		).not.toBeInTheDocument();
	} );
} );
