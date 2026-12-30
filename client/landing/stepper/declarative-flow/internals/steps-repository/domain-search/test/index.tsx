/**
 * @vitest-environment jsdom
 */
import { DomainAvailabilityStatus } from '@automattic/api-core';
import {
	AI_SITE_BUILDER_ONBOARDING_FLOW,
	DOMAIN_FLOW,
	LAUNCH_SITE_FLOW,
	ONBOARDING_FLOW,
} from '@automattic/onboarding';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { vi } from 'vitest';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSite } from '../../../../../hooks/use-site';
import { ONBOARD_STORE } from '../../../../../stores';
import { renderStep } from '../../test/helpers';
import DomainSearchStep from '../index';
import { useNamePulseExperiment } from '../name-pulse-experiment';
import type { OnboardActions } from '@automattic/data-stores';
import type { ReactNode } from 'react';

vi.mock( '../../../../../hooks/use-site', () => ( { useSite: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../results-experiment', () => ( {
	useDomainSearchResultsExperiment: () => ( { isLoading: false, variation: 'control' } ),
} ) );
vi.mock( '../name-pulse-experiment', () => ( {
	useNamePulseExperiment: vi.fn( () => ( { isLoading: false, variation: 'control' } ) ),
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
		query?: string;
		config: {
			showNamePulseSearch?: boolean;
			showSelectCta?: boolean;
			hidePremiumSuggestions?: boolean;
			showSkipSuggestionForFqdn?: boolean;
		};
		slots: { BeforeResults: () => ReactNode; BeforeFullCartItems: () => ReactNode };
		events: {
			onSearchNoticeSkipClick?: ( domainName: string, status: DomainAvailabilityStatus ) => void;
		};
	} ) => (
		<div>
			{ isFirstDomainFreeForFirstYear && <span>first year free pricing</span> }
			<span>{ config.showNamePulseSearch ? 'name pulse results' : 'classic results' }</span>
			{ config.hidePremiumSuggestions && <span>premium suggestions hidden</span> }
			{ config.showSkipSuggestionForFqdn && <span>skip card for full domains</span> }
			{ config.showSelectCta && <span>select cta</span> }
			<span>{ `query: ${ query ?? '' }` }</span>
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
	{
		query = '',
		siteCount = 3,
		isLoggedIn = true,
	}: { query?: string; siteCount?: number; isLoggedIn?: boolean } = {}
) =>
	renderStep(
		<DomainSearchStep
			flow={ flow }
			stepName="domains"
			navigation={ { submit: vi.fn(), goBack: vi.fn() } }
		/>,
		{
			initialEntry: `/domains?siteSlug=example.wordpress.com${ query }`,
			initialState: {
				currentUser: isLoggedIn
					? { id: 1, user: { ID: 1, site_count: siteCount } }
					: { id: null, user: null },
			},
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

describe( 'DomainSearchStep initial query', () => {
	beforeEach( () => {
		sessionStorage.clear();
	} );

	afterEach( () => {
		sessionStorage.clear();
		( dispatch( ONBOARD_STORE ) as OnboardActions ).setSiteTitle( '' );
	} );

	it( 'searches for the site title in the launch-site flow', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Pedro Bakery',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: pedro bakery' ) ).toBeVisible();
	} );

	it( 'keeps the user’s last search over the site title in the launch-site flow', () => {
		sessionStorage.setItem( 'domain-search-query', 'pedro cakes' );
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Pedro Bakery',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: pedro cakes' ) ).toBeVisible();
	} );

	it( 'keeps the user’s last search over the `new` query argument in the launch-site flow', () => {
		sessionStorage.setItem( 'domain-search-query', 'pedro cakes' );
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW, { query: '&new=pedro' } );

		expect( screen.getByText( 'query: pedro cakes' ) ).toBeVisible();
	} );

	it( 'ignores a site title left in the onboarding store by another flow in the launch-site flow', () => {
		( dispatch( ONBOARD_STORE ) as OnboardActions ).setSiteTitle( 'Old Newsletter' );
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: example' ) ).toBeVisible();
	} );

	it( 'searches for the site title when the `new` query argument is a default title in the launch-site flow', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Pedro Bakery',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW, { query: '&new=My%20Site' } );

		expect( screen.getByText( 'query: pedro bakery' ) ).toBeVisible();
	} );

	it( 'searches for the site address in the launch-site flow when the site has no title', () => {
		vi.mocked( useSite ).mockReturnValue( { ...site, name: ' ' } as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: example' ) ).toBeVisible();
	} );

	it( 'searches for a site title with accented Latin letters in the launch-site flow', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Öö',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: öö' ) ).toBeVisible();
	} );

	it( 'searches for a site title without its dots in the launch-site flow', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Dr. Smith Bakery',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: dr smith bakery' ) ).toBeVisible();
	} );

	it( 'keeps the dots of a site title that is a domain name in the launch-site flow', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'PedroBakery.com',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: pedrobakery.com' ) ).toBeVisible();
	} );

	it( 'applies the title rules to the `new` query argument in the launch-site flow', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Пекарня',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW, { query: `&new=${ encodeURIComponent( 'Пекарня' ) }` } );

		expect( screen.getByText( 'query: example' ) ).toBeVisible();
	} );

	it( 'searches for the site address in the launch-site flow when the site has a default title', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'My Site',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: example' ) ).toBeVisible();
	} );

	it( 'searches for the site address in the launch-site flow when the title has no Latin letters or digits', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Пекарня Педро',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW );

		expect( screen.getByText( 'query: example' ) ).toBeVisible();
	} );

	it( 'searches for the site address in other flows', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Pedro Bakery',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( DOMAIN_FLOW );

		expect( screen.getByText( 'query: example' ) ).toBeVisible();
	} );

	it( 'searches for the `new` query argument over the site title', () => {
		vi.mocked( useSite ).mockReturnValue( {
			...site,
			name: 'Pedro Bakery',
		} as ReturnType< typeof useSite > );
		renderDomainSearch( LAUNCH_SITE_FLOW, { query: '&new=pedro' } );

		expect( screen.getByText( 'query: pedro' ) ).toBeVisible();
	} );
} );

describe( 'DomainSearchStep Name Pulse experiment', () => {
	const assignTo = ( variation: ReturnType< typeof useNamePulseExperiment >[ 'variation' ] ) =>
		vi.mocked( useNamePulseExperiment ).mockReturnValue( { isLoading: false, variation } );

	beforeEach( () => {
		vi.mocked( useSite ).mockReturnValue( site as ReturnType< typeof useSite > );
	} );

	afterEach( () => {
		assignTo( 'control' );
	} );

	it( 'shows the classic results in control', () => {
		assignTo( 'control' );
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.getByText( 'classic results' ) ).toBeVisible();
		expect( screen.queryByText( 'select cta' ) ).not.toBeInTheDocument();
	} );

	it( 'shows Name Pulse with the cart buttons in the name_pulse variation', () => {
		assignTo( 'name_pulse' );
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.getByText( 'name pulse results' ) ).toBeVisible();
		expect( screen.getByText( 'premium suggestions hidden' ) ).toBeVisible();
		expect( screen.queryByText( 'select cta' ) ).not.toBeInTheDocument();
	} );

	it( 'shows Name Pulse with the Select buttons in the name_pulse_select variation', () => {
		assignTo( 'name_pulse_select' );
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.getByText( 'name pulse results' ) ).toBeVisible();
		expect( screen.getByText( 'select cta' ) ).toBeVisible();
	} );

	it( 'holds the search while the assignment loads', () => {
		vi.mocked( useNamePulseExperiment ).mockReturnValue( {
			isLoading: true,
			variation: 'control',
		} );
		renderDomainSearch( ONBOARDING_FLOW );

		expect( screen.queryByText( 'classic results' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'name pulse results' ) ).not.toBeInTheDocument();
	} );
} );

describe( 'DomainSearchStep skip card for full domain searches', () => {
	beforeEach( () => {
		vi.mocked( useSite ).mockReturnValue( null );
	} );

	it( 'is shown to a user with no sites', () => {
		renderDomainSearch( ONBOARDING_FLOW, { siteCount: 0 } );

		expect( screen.getByText( 'skip card for full domains' ) ).toBeVisible();
	} );

	it( 'is shown to a signed-out user', () => {
		renderDomainSearch( ONBOARDING_FLOW, { isLoggedIn: false } );

		expect( screen.getByText( 'skip card for full domains' ) ).toBeVisible();
	} );

	it( 'is hidden from a user with a site', () => {
		renderDomainSearch( ONBOARDING_FLOW, { siteCount: 1 } );

		expect( screen.queryByText( 'skip card for full domains' ) ).not.toBeInTheDocument();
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
