/**
 * @vitest-environment jsdom
 */
import { siteByIdQuery, transactionSupportedCountriesQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { CHECKOUT_SITE_STALE_TIME, useCheckoutSite } from '../use-checkout-site';
import useCountryList from '../use-country-list';
import type { PropsWithChildren } from 'react';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	fetchTransactionSupportedCountries: vi.fn( () => Promise.resolve( [] ) ),
	getSite: vi.fn( () => new Promise( () => {} ) ),
} ) );

function renderWithClient< T >( hook: () => T ) {
	const client = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	const wrapper = ( { children }: PropsWithChildren ) => (
		<QueryClientProvider client={ client }>{ children }</QueryClientProvider>
	);
	renderHook( hook, { wrapper } );
	return client;
}

function observedStaleTime( client: QueryClient, queryKey: readonly unknown[] ) {
	const query = client.getQueryCache().find( { queryKey, exact: true } );
	return query?.observers[ 0 ]?.options.staleTime;
}

describe( 'checkout query freshness', () => {
	it( 'keeps the checkout site fresh so late mounts do not refetch it', () => {
		const client = renderWithClient( () => useCheckoutSite( 123 ) );

		expect( observedStaleTime( client, siteByIdQuery( 123 ).queryKey ) ).toBe(
			CHECKOUT_SITE_STALE_TIME
		);
	} );

	it( 'never refetches the supported countries list during a session', () => {
		const client = renderWithClient( () => useCountryList() );

		expect( observedStaleTime( client, transactionSupportedCountriesQuery().queryKey ) ).toBe(
			Infinity
		);
	} );
} );
