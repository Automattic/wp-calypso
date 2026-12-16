import RestClient from '../panel/rest-client';
import { listen } from './events';
import { inboxData } from './inbox-cache';
import { init as initAPI } from './requests';

let client: any;
let provider: unknown;

let surfacesShowingNotes = 0;
export const isShowingNotes = () => surfacesShowingNotes > 0;

export type ClientOptions = { includeNoteContext?: boolean };

export function initClient( wpcom: any, options: ClientOptions = {} ) {
	const nextProvider = initAPI( wpcom );
	if ( client && provider === nextProvider ) {
		return;
	}
	provider = nextProvider;
	if ( client ) {
		client.dispose();
	} else {
		document.addEventListener( 'visibilitychange', () => {
			client.setVisibility( { isShowing: client.isShowing, isVisible: ! document.hidden } );
			if ( ! document.hidden ) {
				client.refreshNotes();
			}
		} );
	}
	client = new RestClient( inboxData, options );
	client.setVisibility( { isShowing: isShowingNotes(), isVisible: ! document.hidden } );
}

export function getClient() {
	return client;
}

function setIsShowing( isShowing: boolean ) {
	client?.setVisibility( { isShowing, isVisible: ! document.hidden } );
}

/**
 * Marks the notes as on screen until the returned function is called.
 *
 * The panel and the inbox can be mounted at the same time for a moment, in either order, so the
 * notes stay "showing" until the last of them is gone.
 */
export function showNotes(): () => void {
	surfacesShowingNotes++;
	setIsShowing( true );

	return () => {
		surfacesShowingNotes--;
		if ( surfacesShowingNotes === 0 ) {
			setIsShowing( false );
		}
	};
}

type SubscriberNotification = {
	targetSiteId: number;
	receivedAt: number;
	type: 'follow';
	wasVisibleAtReceipt: boolean;
};

export function subscribeUnseenCount(
	wpcom: any,
	onCount: ( count: number ) => void,
	onSubscriberNotification?: ( notification: SubscriberNotification ) => void | Promise< void >,
	options: ClientOptions = {}
): () => void {
	initClient( wpcom, options );

	const handlers = {
		APP_RENDER_NOTES: [
			( _source: unknown, action: unknown ) => {
				const { newNoteCount, subscriberNotifications } = action as {
					newNoteCount: number;
					subscriberNotifications?: SubscriberNotification[];
				};
				onCount( newNoteCount );
				subscriberNotifications?.forEach( ( notification ) => {
					if (
						notification.type === 'follow' &&
						typeof notification.wasVisibleAtReceipt === 'boolean' &&
						Number.isSafeInteger( notification.targetSiteId ) &&
						notification.targetSiteId > 0 &&
						Number.isSafeInteger( notification.receivedAt )
					) {
						void onSubscriberNotification?.( notification );
					}
				} );
			},
		],
	};

	return listen( handlers );
}
