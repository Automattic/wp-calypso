/**
 * @vitest-environment jsdom
 */
import noticesReducer from 'calypso/state/notices/reducer';
import { getNotices } from 'calypso/state/notices/selectors';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import useUnsubscribedNotice from '../use-unsubscribed-notice';

const renderUnsubscribedNotice = () =>
	renderHookWithProvider( () => useUnsubscribedNotice(), {
		reducers: { notices: noticesReducer },
	} );

const noticesIn = ( store: { getState: () => unknown } ) =>
	getNotices( store.getState() ).map( ( { status, text } ) => ( { status, text } ) );

describe( 'useUnsubscribedNotice', () => {
	it( 'shows the success notice once and removes the status from the URL', () => {
		window.history.replaceState( null, '', '/reader/subscriptions/comments?status=unsubscribed' );

		const { store } = renderUnsubscribedNotice();

		expect( noticesIn( store ) ).toEqual( [
			{ status: 'is-success', text: 'You have successfully unsubscribed.' },
		] );
		expect( window.location.search ).toBe( '' );
	} );

	it( 'shows nothing without the unsubscribed status', () => {
		window.history.replaceState( null, '', '/reader/subscriptions/comments' );

		const { store } = renderUnsubscribedNotice();

		expect( noticesIn( store ) ).toEqual( [] );
	} );
} );
