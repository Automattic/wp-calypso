/**
 * @vitest-environment jsdom
 */
import { siteByIdQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { CHECKOUT_SITE_STALE_TIME, useCheckoutSite } from '../use-checkout-site';
import type { PropsWithChildren } from 'react';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	fetchSite: vi.fn( () => new Promise( () => {} ) ),
	getSite: vi.fn( () => new Promise( () => {} ) ),
} ) );

describe( 'useCheckoutSite', () => {
	it( 'reuses the fetched site for a while so later mounts do not refetch it', () => {
		const client = new QueryClient();
		const wrapper = ( { children }: PropsWithChildren ) => (
			<QueryClientProvider client={ client }>{ children }</QueryClientProvider>
		);
		renderHook( () => useCheckoutSite( 123 ), { wrapper } );

		const query = client
			.getQueryCache()
			.find( { queryKey: siteByIdQuery( 123 ).queryKey, exact: true } );
		expect( query?.observers[ 0 ]?.options.staleTime ).toBe( CHECKOUT_SITE_STALE_TIME );
	} );
} );
