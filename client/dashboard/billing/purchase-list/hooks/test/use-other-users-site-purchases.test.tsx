/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { type ReactNode } from 'react';
import { vi } from 'vitest';
import { AuthContext } from '../../../../app/auth';
import { useOtherUsersSitePurchases } from '../use-other-users-site-purchases';
import type { Purchase, Site, User } from '@automattic/api-core';

const VIEWER_ID = 1;
const OTHER_USER_ID = 2;

const managedSite = { ID: 100, capabilities: { manage_options: true } } as Site;
const unmanagedSite = { ID: 200, capabilities: { manage_options: false } } as Site;

function makePurchase( ID: number, user_id: number ) {
	return { ID, user_id, blog_id: managedSite.ID } as Purchase;
}

function mockSitePurchases( siteId: number, purchases: Purchase[] ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/upgrades' )
		.query( { site: siteId } )
		.reply( 200, purchases );
}

function makeWrapper() {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	return function Wrapper( { children }: { children: ReactNode } ) {
		return (
			<QueryClientProvider client={ queryClient }>
				<AuthContext.Provider value={ { user: { ID: VIEWER_ID } as User, logout: vi.fn() } }>
					{ children }
				</AuthContext.Provider>
			</QueryClientProvider>
		);
	};
}

describe( 'useOtherUsersSitePurchases', () => {
	// CHE-585: a site filter hid purchases another administrator made on the site.
	test( 'returns purchases on a filtered site that belong to other users', async () => {
		const scope = mockSitePurchases( managedSite.ID, [
			makePurchase( 1, VIEWER_ID ),
			makePurchase( 2, OTHER_USER_ID ),
		] );

		const { result } = renderHook(
			() => useOtherUsersSitePurchases( { siteIds: [ managedSite.ID ], sites: [ managedSite ] } ),
			{ wrapper: makeWrapper() }
		);

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( scope.isDone() ).toBe( true );
		// The viewer's own purchases come from `userPurchasesQuery()`, so they are left out here.
		expect( result.current.purchases.map( ( purchase ) => purchase.ID ) ).toEqual( [ 2 ] );
	} );

	// The site endpoint rejects non-managers, so asking would only fill the cache with errors.
	test( 'does not fetch for filtered sites the viewer cannot manage', async () => {
		const scope = mockSitePurchases( unmanagedSite.ID, [] );

		const { result } = renderHook(
			() =>
				useOtherUsersSitePurchases( {
					siteIds: [ unmanagedSite.ID ],
					sites: [ unmanagedSite ],
				} ),
			{ wrapper: makeWrapper() }
		);

		expect( result.current ).toEqual( { purchases: [], isLoading: false } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( scope.isDone() ).toBe( false );
	} );

	// SHILL-2948: domain-only sites aren't in the sites list, so there is no capability to check.
	test( 'returns purchases on a filtered domain-only site', async () => {
		const scope = mockSitePurchases( 300, [ makePurchase( 3, OTHER_USER_ID ) ] );

		const { result } = renderHook(
			() =>
				useOtherUsersSitePurchases( { siteIds: [ 300 ], sites: [], domainOnlySiteIds: [ 300 ] } ),
			{ wrapper: makeWrapper() }
		);

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( scope.isDone() ).toBe( true );
		expect( result.current.purchases.map( ( purchase ) => purchase.ID ) ).toEqual( [ 3 ] );
	} );
} );
