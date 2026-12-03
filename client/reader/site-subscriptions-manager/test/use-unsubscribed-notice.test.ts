/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import useUnsubscribedNotice from '../use-unsubscribed-notice';

const mockDispatch = vi.fn();
vi.mock( 'calypso/state', () => ( {
	useDispatch: () => mockDispatch,
} ) );

describe( 'useUnsubscribedNotice', () => {
	beforeEach( () => {
		mockDispatch.mockClear();
	} );

	it( 'shows the success notice once and removes the status from the URL', () => {
		window.history.replaceState( null, '', '/reader/subscriptions/comments?status=unsubscribed' );

		renderHook( () => useUnsubscribedNotice() );

		expect( mockDispatch ).toHaveBeenCalledTimes( 1 );
		expect( mockDispatch.mock.calls[ 0 ][ 0 ] ).toMatchObject( {
			notice: { status: 'is-success', text: 'You have successfully unsubscribed.' },
		} );
		expect( window.location.search ).toBe( '' );
	} );

	it( 'shows nothing without the unsubscribed status', () => {
		window.history.replaceState( null, '', '/reader/subscriptions/comments' );

		renderHook( () => useUnsubscribedNotice() );

		expect( mockDispatch ).not.toHaveBeenCalled();
	} );
} );
