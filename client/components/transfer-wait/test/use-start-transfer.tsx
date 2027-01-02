/**
 * @vitest-environment jsdom
 */
import { queryClient, siteLatestAtomicTransferQuery } from '@automattic/api-queries';
import { act, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import noticesReducer from 'calypso/state/notices/reducer';
import { getNotices } from 'calypso/state/notices/selectors';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import { useStartTransfer } from '../use-start-transfer';
import type { AtomicTransfer } from '@automattic/api-core';
import type { Store } from 'redux';

const renderStartTransfer = () => {
	const result = renderHookWithProvider(
		( { siteId }: { siteId: number } ) => useStartTransfer( siteId ),
		{ reducers: { notices: noticesReducer }, initialProps: { siteId: 1 } }
	);
	return result as typeof result & { store: Store };
};

describe( 'useStartTransfer', () => {
	afterEach( () => {
		nock.cleanAll();
	} );

	it( 'starts the transfer with the context and data center, then continues', async () => {
		const initiate = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate', {
				context: 'hosting',
				geo_affinity: 'eu',
			} )
			.reply( 200, { transfer_id: 42 } );
		const onSuccess = vi.fn();
		const { result } = renderStartTransfer();

		act( () =>
			result.current.startTransfer( { context: 'hosting', geoAffinity: 'eu', onSuccess } )
		);

		await waitFor( () => expect( onSuccess ).toHaveBeenCalled() );
		expect( initiate.isDone() ).toBe( true );
	} );

	it( 'still continues when the button that started the transfer is gone before it answers', async () => {
		// Classic Calypso swaps the button for progress copy as soon as its own status poll sees the
		// new transfer, which can happen before the start request answers.
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.delay( 50 )
			.reply( 200, { transfer_id: 42 } );
		const onSuccess = vi.fn();
		const { result, unmount } = renderStartTransfer();

		act( () => result.current.startTransfer( { context: 'hosting', onSuccess } ) );
		unmount();

		await waitFor( () => expect( onSuccess ).toHaveBeenCalled() );
	} );

	it( 'continues for each site it started after switching to another site', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.delay( 100 )
			.reply( 200, { transfer_id: 42 } );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/2/automated-transfers/initiate' )
			.delay( 300 )
			.reply( 200, { transfer_id: 43 } );
		const latestTransferKey = ( siteId: number ) =>
			siteLatestAtomicTransferQuery( siteId ).queryKey;
		queryClient.setQueryData( latestTransferKey( 1 ), {} as AtomicTransfer );
		queryClient.setQueryData( latestTransferKey( 2 ), {} as AtomicTransfer );
		const onFirstSuccess = vi.fn();
		const onSecondSuccess = vi.fn();
		const { result, rerender } = renderStartTransfer();

		try {
			act( () =>
				result.current.startTransfer( { context: 'hosting', onSuccess: onFirstSuccess } )
			);
			await waitFor( () => expect( result.current.isPending ).toBe( true ) );
			rerender( { siteId: 2 } );
			act( () =>
				result.current.startTransfer( { context: 'hosting', onSuccess: onSecondSuccess } )
			);

			await waitFor( () => expect( onFirstSuccess ).toHaveBeenCalled() );
			expect( onSecondSuccess ).not.toHaveBeenCalled();
			expect( queryClient.getQueryState( latestTransferKey( 1 ) )?.isInvalidated ).toBe( true );
			expect( queryClient.getQueryState( latestTransferKey( 2 ) )?.isInvalidated ).toBe( false );
			await waitFor( () => expect( onSecondSuccess ).toHaveBeenCalledTimes( 1 ) );
			expect( onFirstSuccess ).toHaveBeenCalledTimes( 1 );
		} finally {
			queryClient.clear();
		}
	} );

	it( 'stays put and says so when the transfer does not start', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.reply( 200, {} );
		const onSuccess = vi.fn();
		const { result, store } = renderStartTransfer();

		act( () => result.current.startTransfer( { context: 'hosting', onSuccess } ) );

		await waitFor( () => expect( getNotices( store.getState() ) ).toHaveLength( 1 ) );
		expect( getNotices( store.getState() )[ 0 ].status ).toBe( 'is-error' );
		expect( onSuccess ).not.toHaveBeenCalled();
	} );
} );
