import { vi } from 'vitest';
import { store, init as initState } from '../../panel/state';
import getIsPanelOpen from '../../panel/state/selectors/get-is-panel-open';
import { getClient, initClient, showNotes, subscribeUnseenCount } from '../client';

vi.mock( '../../panel/rest-client', () => ( {
	default: vi.fn( function () {
		return { setVisibility: vi.fn() };
	} ),
} ) );
vi.mock( '../../panel/rest-client/wpcom', () => ( { init: vi.fn() } ) );

describe( 'subscribeUnseenCount', () => {
	beforeEach( () => {
		initState();
	} );

	it( 'keeps one count callback and forwards each live subscriber candidate', () => {
		const onCount = vi.fn();
		const onSubscriberNotification = vi.fn();
		const subscriberNotifications = [
			{ targetSiteId: 23, type: 'follow', receivedAt: 100, wasVisibleAtReceipt: true },
			{ targetSiteId: 24, type: 'follow', receivedAt: 101, wasVisibleAtReceipt: true },
		];
		const unsubscribe = subscribeUnseenCount( {}, onCount, onSubscriberNotification );

		store.dispatch( {
			type: 'APP_RENDER_NOTES',
			newNoteCount: 2,
			latestType: 'follow',
			subscriberNotifications,
		} );

		expect( onCount ).toHaveBeenCalledTimes( 1 );
		expect( onCount ).toHaveBeenCalledWith( 2, 'follow' );
		expect( onSubscriberNotification ).toHaveBeenNthCalledWith( 1, subscriberNotifications[ 0 ] );
		expect( onSubscriberNotification ).toHaveBeenNthCalledWith( 2, subscriberNotifications[ 1 ] );

		unsubscribe();
		store.dispatch( {
			type: 'APP_RENDER_NOTES',
			newNoteCount: 1,
			subscriberNotifications,
		} );

		expect( onCount ).toHaveBeenCalledTimes( 1 );
		expect( onSubscriberNotification ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'does not invoke the optional callback for baseline render actions or existing two-argument subscribers', () => {
		const onCount = vi.fn();
		const onSubscriberNotification = vi.fn();
		const unsubscribe = subscribeUnseenCount( {}, onCount );
		const unsubscribeWithCallback = subscribeUnseenCount( {}, vi.fn(), onSubscriberNotification );

		store.dispatch( { type: 'APP_RENDER_NOTES', newNoteCount: 0, latestType: null } );

		expect( onCount ).toHaveBeenCalledWith( 0, null );
		expect( onSubscriberNotification ).not.toHaveBeenCalled();

		unsubscribe();
		unsubscribeWithCallback();
	} );
} );

describe( 'showNotes', () => {
	beforeEach( () => {
		initState();
		initClient( {} );
		vi.mocked( getClient().setVisibility ).mockClear();
	} );

	it( 'marks the notes as showing until it is undone', () => {
		const hideNotes = showNotes();

		expect( getIsPanelOpen( store.getState() ) ).toBe( true );
		expect( getClient().setVisibility ).toHaveBeenLastCalledWith(
			expect.objectContaining( { isShowing: true } )
		);

		hideNotes();

		expect( getIsPanelOpen( store.getState() ) ).toBe( false );
		expect( getClient().setVisibility ).toHaveBeenLastCalledWith(
			expect.objectContaining( { isShowing: false } )
		);
	} );

	it( 'keeps the notes showing when one surface goes away after another has appeared', () => {
		const hidePanel = showNotes();
		const hideInbox = showNotes();

		hidePanel();

		expect( getIsPanelOpen( store.getState() ) ).toBe( true );
		expect( getClient().setVisibility ).toHaveBeenLastCalledWith(
			expect.objectContaining( { isShowing: true } )
		);

		hideInbox();

		expect( getIsPanelOpen( store.getState() ) ).toBe( false );
	} );
} );
