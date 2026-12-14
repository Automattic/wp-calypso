/**
 * @vitest-environment jsdom
 */
import { DomainSubtype } from '@automattic/api-core';
import { domainQuery, siteByIdQuery, userPurchasesQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
	Outlet,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	useParams,
	useRouterState,
} from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import DomainSidebar from '..';
import { AnalyticsProvider } from '../../../../app/analytics';
import { setTransientQueryParamsAtPathname } from '../../../../app/transient-query-params';
import { useActions } from '../../../domain-list/dataviews/actions';
import type { DomainSummary, Site } from '@automattic/api-core';

vi.mock( '../../../../app-dotcom/routes/domains/domain/route', async () => {
	const { useParams } =
		await vi.importActual< typeof import( '@tanstack/react-router' ) >( '@tanstack/react-router' );
	return {
		domainRoute: { useParams: () => useParams( { strict: false } ) },
		domainOverviewRoute: { fullPath: '/domains/$domainName' },
		domainTransferRoute: { fullPath: '/domains/$domainName/transfer' },
	};
} );
vi.mock( '../../../../app-dotcom/routes/sites/site/route', () => ( {
	siteOverviewRoute: { fullPath: '/sites/$siteSlug' },
} ) );
vi.mock( '../../../../app-dotcom/routes/sites/site/domains/route', () => ( {
	siteDomainsRoute: { fullPath: '/sites/$siteSlug/domains' },
} ) );
vi.mock( '../domain-switcher-item', () => ( { default: () => null } ) );

const domain = {
	domain: 'example.com',
	blog_id: 123,
	site_slug: 'domain-slug.wordpress.com',
	subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Registration' },
} as DomainSummary;
const site = { ID: 123, slug: 'site-slug.com' } as Site;

function ViewSettings( { siteList }: { siteList?: Site } ) {
	const actions = useActions( { site: siteList, layout: 'table' } );
	const viewSettings = actions.find( ( { id } ) => id === 'manage-domain' ) as unknown as {
		callback: ( items: DomainSummary[] ) => void;
	};
	return <button onClick={ () => viewSettings.callback( [ domain ] ) }>View settings</button>;
}

function renderAt( url: string ) {
	const rootRoute = createRootRoute( {
		component: function Root() {
			const { domainName } = useParams( { strict: false } );
			const pathname = useRouterState( { select: ( state ) => state.location.pathname } );
			return (
				<>
					{ domainName && ! pathname.endsWith( '/no-sidebar' ) && <DomainSidebar /> }
					<Outlet />
				</>
			);
		},
	} );
	const page = ( path: string, component: () => React.ReactNode = () => null ) =>
		createRoute( { getParentRoute: () => rootRoute, path, component } );
	const router = createRouter( {
		history: createMemoryHistory( { initialEntries: [ url ] } ),
		routeTree: rootRoute.addChildren( [
			page( 'domains', () => <ViewSettings /> ),
			page( 'domains/$domainName' ),
			page( 'domains/$domainName/dns' ),
			page( 'domains/$domainName/no-sidebar' ),
			page( 'sites/$siteSlug/domains', () => <ViewSettings siteList={ site } /> ),
		] ),
	} );

	const queryClient = new QueryClient( { defaultOptions: { queries: { staleTime: Infinity } } } );
	queryClient.setQueryData( domainQuery( domain.domain ).queryKey, domain as never );
	queryClient.setQueryData( domainQuery( 'other.com' ).queryKey, {
		...domain,
		domain: 'other.com',
	} as never );
	queryClient.setQueryData( siteByIdQuery( site.ID ).queryKey, site );
	queryClient.setQueryData( userPurchasesQuery().queryKey, [] );

	render(
		<QueryClientProvider client={ queryClient }>
			<AnalyticsProvider client={ { recordTracksEvent: vi.fn(), recordPageView: vi.fn() } }>
				<RouterProvider router={ router } />
			</AnalyticsProvider>
		</QueryClientProvider>
	);

	return ( to: string ) => act( () => router.history.push( to ) );
}

const findBackLink = ( name: string ) => screen.findByRole( 'link', { name } );

describe( 'DomainSidebar', () => {
	afterEach( () => setTransientQueryParamsAtPathname( '/domains/example.com', {} ) );

	test( 'goes back to the site, by its current slug, when opened from it', async () => {
		renderAt( '/domains/example.com?back_to=site-domains' );

		expect( await findBackLink( 'Back to site' ) ).toHaveAttribute(
			'href',
			'/sites/site-slug.com/domains'
		);
	} );

	test( 'goes back to Domains when opened without `back_to`', async () => {
		renderAt( '/domains/example.com' );

		expect( await findBackLink( 'Back to Domains' ) ).toHaveAttribute( 'href', '/domains' );
	} );

	test( 'keeps the origin on subpages and on returning to the overview without `back_to`', async () => {
		const goTo = renderAt( '/domains/example.com?back_to=site-domains' );
		await findBackLink( 'Back to site' );

		await goTo( '/domains/example.com/dns' );

		expect( await findBackLink( 'Back to site' ) ).toBeVisible();
		const overview = screen.getByRole( 'link', { name: 'Overview' } );
		expect( overview ).toHaveAttribute( 'href', '/domains/example.com?back_to=site-domains' );
		expect( overview ).toHaveAttribute( 'aria-current', 'page' );

		await goTo( '/domains/example.com' );

		expect( await findBackLink( 'Back to site' ) ).toBeVisible();
	} );

	test( 'keeps the origin when the sidebar remounts inside the domain', async () => {
		const goTo = renderAt( '/domains/example.com?back_to=site-domains' );
		await findBackLink( 'Back to site' );

		await goTo( '/domains/example.com/no-sidebar' );
		await waitFor( () => expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument() );
		await goTo( '/domains/example.com/dns' );

		expect( await findBackLink( 'Back to site' ) ).toBeVisible();
	} );

	test.each( [ '/sites/site-slug.com/domains', '/domains/other.com' ] )(
		'forgets the origin after going to %s',
		async ( destination ) => {
			const goTo = renderAt( '/domains/example.com?back_to=site-domains' );
			await findBackLink( 'Back to site' );

			await goTo( destination );
			await waitFor( () =>
				expect( screen.queryByRole( 'link', { name: 'Back to site' } ) ).not.toBeInTheDocument()
			);
			await goTo( '/domains/example.com/dns' );

			expect( await findBackLink( 'Back to Domains' ) ).toBeVisible();
		}
	);

	test.each( [
		[ '/sites/site-slug.com/domains', 'Back to site' ],
		[ '/domains', 'Back to Domains' ],
	] )( '"View settings" from %s shows "%s"', async ( url, backLabel ) => {
		renderAt( url );

		await userEvent.click( await screen.findByRole( 'button', { name: 'View settings' } ) );

		expect( await findBackLink( backLabel ) ).toBeVisible();
	} );
} );
