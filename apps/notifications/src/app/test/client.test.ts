import { vi } from 'vitest';
import { resetInbox } from '../../testing-library/reset-inbox';
import { isShowingNotes, getClient, initClient, showNotes, subscribeUnseenCount } from '../client';
import { emit } from '../events';

vi.mock( '../../panel/rest-client', () => ( {
	default: vi.fn( function () {
		return { setVisibility: vi.fn() };
	} ),
} ) );
vi.mock( '../requests', () => ( { init: vi.fn() } ) );

describe( 'subscribeUnseenCount', () => {
	beforeEach( () => {
		resetInbox();
	} );

	it( 'keeps one count callback and forwards each live subscriber candidate', () => {
		const onCount = vi.fn();
		const onSubscriberNotification = vi.fn();
		const subscriberNotifications = [
			{ targetSiteId: 23, type: 'follow', receivedAt: 100, wasVisibleAtReceipt: true },
			{ targetSiteId: 24, type: 'follow', receivedAt: 101, wasVisibleAtReceipt: true },
		];
		const unsubscribe = subscribeUnseenCount( {}, onCount, onSubscriberNotification );

		emit( {
			type: 'APP_RENDER_NOTES',
			newNoteCount: 2,
			subscriberNotifications,
		} );

		expect( onCount ).toHaveBeenCalledTimes( 1 );
		expect( onCount ).toHaveBeenCalledWith( 2 );
		expect( onSubscriberNotification ).toHaveBeenNthCalledWith( 1, subscriberNotifications[ 0 ] );
		expect( onSubscriberNotification ).toHaveBeenNthCalledWith( 2, subscriberNotifications[ 1 ] );

		unsubscribe();
		emit( {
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

		emit( { type: 'APP_RENDER_NOTES', newNoteCount: 0 } );

		expect( onCount ).toHaveBeenCalledWith( 0 );
		expect( onSubscriberNotification ).not.toHaveBeenCalled();

		unsubscribe();
		unsubscribeWithCallback();
	} );
} );

describe( 'showNotes', () => {
	beforeEach( () => {
		resetInbox();
		initClient( {} );
		vi.mocked( getClient().setVisibility ).mockClear();
	} );

	it( 'marks the notes as showing until it is undone', () => {
		const hideNotes = showNotes();

		expect( isShowingNotes() ).toBe( true );
		expect( getClient().setVisibility ).toHaveBeenLastCalledWith(
			expect.objectContaining( { isShowing: true } )
		);

		hideNotes();

		expect( isShowingNotes() ).toBe( false );
		expect( getClient().setVisibility ).toHaveBeenLastCalledWith(
			expect.objectContaining( { isShowing: false } )
		);
	} );

	it( 'keeps the notes showing when one surface goes away after another has appeared', () => {
		const hidePanel = showNotes();
		const hideInbox = showNotes();

		hidePanel();

		expect( isShowingNotes() ).toBe( true );
		expect( getClient().setVisibility ).toHaveBeenLastCalledWith(
			expect.objectContaining( { isShowing: true } )
		);

		hideInbox();

		expect( isShowingNotes() ).toBe( false );
	} );
} );
