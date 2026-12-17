/** @vitest-environment jsdom */
import { getPlan, PLAN_PERSONAL } from '@automattic/calypso-products';
import { browserLocation } from '@automattic/calypso-url';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ThemeTierBadgeContextProvider } from '../theme-tier-badge-context';
import ThemeTierStyleVariationBadge from '../theme-tier-style-variation-badge';

vi.mock( '@automattic/calypso-products', async () => ( {
	...( await vi.importActual( '@automattic/calypso-products' ) ),
	getPlan: vi.fn(),
} ) );

describe( 'ThemeTierStyleVariationBadge', () => {
	const siteSlug = 'example.wordpress.com';
	const siteId = 1;

	// Create a QueryClient instance
	const createTestQueryClient = () =>
		new QueryClient( {
			defaultOptions: {
				queries: {
					retry: false, // Disable retries for tests
					cacheTime: 0, // Disable cache
				},
			},
		} );

	// Utility to wrap component with QueryClientProvider
	const renderWithQueryClient = ( ui ) => {
		const queryClient = createTestQueryClient();
		return render(
			<ThemeTierBadgeContextProvider canGoToCheckout siteId={ siteId } siteSlug={ siteSlug }>
				<QueryClientProvider client={ queryClient }>{ ui }</QueryClientProvider>
			</ThemeTierBadgeContextProvider>
		);
	};

	beforeEach( () => {
		vi.clearAllMocks();

		window.history.replaceState( null, '', '/themes/example.wordpress.com' );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	test( 'should render upgrade label', () => {
		renderWithQueryClient( <ThemeTierStyleVariationBadge /> );

		const upgradeLabel = screen.getByText( 'Upgrade' );
		expect( upgradeLabel ).toBeInTheDocument();
	} );

	test( 'should render a link to the plan on the tooltip content', async () => {
		const title = 'Premium';
		getPlan.mockImplementation( () => ( {
			getTitle: () => title,
		} ) );

		renderWithQueryClient( <ThemeTierStyleVariationBadge /> );

		userEvent.hover( screen.getByText( 'Upgrade' ) );

		const button = await screen.findByRole( 'button', { name: `${ title } plan` } );
		await act( async () => {
			await userEvent.click( button );
		} );

		await waitFor( () =>
			expect( browserLocation.assign ).toHaveBeenCalledWith(
				`/checkout/${ siteSlug }/${ PLAN_PERSONAL }?redirect_to=%2Fthemes%2Fexample.wordpress.com`
			)
		);
	} );
} );
