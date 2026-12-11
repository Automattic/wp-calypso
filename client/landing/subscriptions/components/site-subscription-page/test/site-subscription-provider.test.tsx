/**
 * @vitest-environment jsdom
 */
import { buildQueryKey } from '@automattic/data-stores/src/reader/helpers';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { Path, useSiteSubscription } from 'calypso/blocks/reader-site-subscription/context';
import { SiteSubscriptionProvider } from '../site-subscription-provider';

const BackButton = () => {
	const { navigate } = useSiteSubscription();
	return <button onClick={ () => navigate( Path.ManageAllSubscriptions ) }>Back</button>;
};

async function goBack( subkey: string ) {
	window.subscriptionManagementSubkey = subkey;

	// Seeded and never stale, so the page makes no request.
	const queryClient = new QueryClient( { defaultOptions: { queries: { staleTime: Infinity } } } );
	queryClient.setQueryData(
		buildQueryKey( [ 'read', 'site-subscription-details', '123', '' ], false, undefined ),
		{ ID: '1', blog_ID: '123' }
	);

	render(
		<QueryClientProvider client={ queryClient }>
			<MemoryRouter initialEntries={ [ '/subscriptions/site/123' ] }>
				<Routes>
					<Route
						path="/subscriptions/site/:blogId/*"
						element={
							<SiteSubscriptionProvider>
								<BackButton />
							</SiteSubscriptionProvider>
						}
					/>
					<Route path="/subscriptions/sites" element={ <p>All subscriptions</p> } />
				</Routes>
			</MemoryRouter>
		</QueryClientProvider>
	);

	await userEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );
}

describe( 'SiteSubscriptionProvider', () => {
	afterEach( () => {
		delete window.subscriptionManagementSubkey;
	} );

	it( 'does not open the list for a session limited to one site', async () => {
		await goBack( 'u1-123-1700000000-abcdef.reader@example.com' );
		expect( screen.queryByText( 'All subscriptions' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'a management session', 'm1-1700000000-abcdef.reader@example.com' ],
		[ 'any other session', '0123456789abcdef0123456789abcdef.reader@example.com' ],
	] )( 'opens the list for %s', async ( label, subkey ) => {
		await goBack( subkey );
		expect( screen.getByText( 'All subscriptions' ) ).toBeVisible();
	} );
} );
