/**
 * @vitest-environment jsdom
 */
import { siteByIdQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { ClaimedSiteLive } from '../claimed-site-live';

vi.mock( 'calypso/state', () => ( { useSelector: () => 'owner@example.com' } ) );
vi.stubGlobal(
	'ResizeObserver',
	class {
		observe() {}
		unobserve() {}
		disconnect() {}
	}
);

const renderWith = ( site: object, domain?: string ) => {
	const client = new QueryClient( {
		defaultOptions: { queries: { staleTime: Infinity } },
	} );
	client.setQueryData( siteByIdQuery( 123 ).queryKey, {
		ID: 123,
		name: 'Rise & Shine',
		URL: 'https://rise.wpcomstaging.com',
		slug: 'rise.wpcomstaging.com',
		...site,
	} as never );
	render(
		<QueryClientProvider client={ client }>
			<ClaimedSiteLive siteId={ 123 } planName="Business" domain={ domain } />
		</QueryClientProvider>
	);
};

describe( 'ClaimedSiteLive', () => {
	it( 'waits for WordPress.com to launch the site', () => {
		renderWith( { launch_status: 'unlaunched', is_coming_soon: true } );

		expect( screen.getByRole( 'heading', { name: 'Your site is going live' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: /Visit your site/ } ) ).not.toBeInTheDocument();
	} );

	it( 'links to the site once it is launched', () => {
		renderWith( { launch_status: 'launched', is_coming_soon: false } );

		expect( screen.getByRole( 'heading', { name: 'Your site is live' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /Visit your site/ } ) ).toHaveAttribute(
			'href',
			'https://rise.wpcomstaging.com'
		);
	} );

	it( 'gives the address that works while the new domain is set up', () => {
		renderWith( { launch_status: 'launched', is_coming_soon: false }, 'riseandshine.com' );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'Anyone can now visit Rise & Shine at rise.wpcomstaging.com. riseandshine.com will be its address soon.'
		);
	} );
} );
