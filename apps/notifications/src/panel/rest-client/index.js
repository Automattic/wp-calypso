import debugFactory from 'debug';
import repliesCache from '../comment-replies-cache';
import { reportRequestError } from '../helpers/log-error';
import { getTracksSurface, recordTracksEvent } from '../helpers/stats';
import { store } from '../state';
import actions from '../state/actions';
import getAllNotes from '../state/selectors/get-all-notes';
import getFilteredNoteIds from '../state/selectors/get-filtered-note-ids';
import getStoredNotes from '../state/selectors/get-notes';
import { getFilters } from '../templates/filters';
import { fetchNote, listNotes, sendLastSeenTime, subscribeToNoteStream } from './wpcom';

const debug = debugFactory( 'notifications:rest-client' );

const NOTE_FIELDS = 'id,type,unread,body,subject,timestamp,meta,note_hash,variant';

const settings = {
	max_refresh_ms: 180000,
	refresh_ms: 30000,
	panel_refresh_min_ms: 2000,
	initial_limit: 10,
	// Network page size for load-more. May be smaller than the note list's render
	// window (NOTES_PER_PAGE); the list fetches as many pages as needed to fill
	// the window, so the window never outruns the loaded notes.
	increment_limit: 10,
	max_limit: 1000,
};

export class Client {
	constructor( { includeNoteContext = false } = {} ) {
		this.noteList = [];
		this.notesRequest = null;
		this.pendingNotesRequest = null;
		this.timeout = false;
		this.isVisible = false;
		this.isShowing = false;
		this.lastSeenTime = 0;
		this.nextPanelRefreshAt = 0;
		// Latches once the server has no older notes left, so load-more stops paging.
		this.allNotesLoaded = false;
		// Latches once the unfiltered list has loaded. Until then a failed load shows
		// an error, and the client keeps polling even while subscribed to live updates.
		this.listLoaded = false;
		// Active tab's server-side filter (e.g. `{ unread: 1 }`), or null for the
		// unfiltered "all" list. When set, getFilteredNotes fetches matching notes.
		this.filter = null;
		// Active tab name; the cache key for its id list and load-more state.
		this.filterName = 'all';
		// Per-tab load-more exhaustion, keyed by tab name.
		this.filteredHasMore = {};
		this.gettingFilteredNotes = false;
		// Set when a refresh was asked for while a filtered fetch was in flight.
		this.filteredRefreshPending = false;
		// Per tab, the oldest note of an older page the server cut before it added anything.
		// Asking again would build the same note again, so the tab stops paging there.
		this.loadMoreStalledAt = {};
		// After a cut head: `list`, what the list check that asked for it saw (null when no check
		// did), and `built`, the notes the head returned. See isListOfCutHead().
		this.cutHeadList = null;
		// Set when the first load was cut before it built anything: only "Try again" reloads it.
		this.waitingForRetryLoad = false;
		// True while setVisibility() runs main() for a panel the person opened.
		this.openingPanel = false;
		// Set when the person opened the panel while a request was in flight.
		this.listCheckAskedByUser = false;
		this.loadMoreBackoff = {};
		this.loadMoreTimer = null;
		this.retries = 0;
		this.subscribeTry = 0;
		this.subscribeTries = 3;
		this.subscribing = false;
		this.subscribed = false;
		// Pinghub doesn't keep pushes for a connection that isn't there, so once an open
		// connection drops, notes can arrive that no push announces, until a request sent
		// on a later connection finds the list up to date. `connectionId` counts the
		// connections opened.
		this.mayHaveMissedNotes = false;
		this.connectionId = 0;
		this.firstRender = true;
		this.locale = null;
		this.includeNoteContext = includeNoteContext;
		this.inbox = [];

		window.addEventListener( 'storage', handleStorageEvent.bind( this ) );

		this.main( this );
	}
}

/**
 * @typedef Notification
 *
 * @property {string} id      Notification ID.
 * @property {number} version Version of copy of notification data.
 * @property {object} data    Notification data.
 */

/**
 * Stores Simperium state for polling.
 *
 * @typedef SimperiumState
 *
 * @property {string|null}                  currentCv     Last seen CV for bucket.
 * @property {Record<string, Notification>} notifications Notification data.
 */

/**
 * @type {SimperiumState}
 */
let simperiumState = {
	currentCv: null,
	notifications: {},
};

/**
 * @typedef ClientMessage
 * @type {['delete', string] | ['add', string, Notification]}
 */

/**
 * Connects to Simperium and loops via HTTP long-polling.
 *
 * @param {string}      token API token for user's Simperium account.
 * @param {MessagePort} port  Communicates out to client application.
 */
const simperiumLoop = async ( token, port ) => {
	const { current: currentCv, index } = await fetch(
		'https://api.simperium.com/1/victims-markets-c61/note20/index',
		{
			headers: { 'X-Simperium-Token': token },
		}
	).then( ( r ) => r.json() );

	simperiumState.currentCv = currentCv;

	const currentIds = new Set();
	const pendingIds = [];
	for ( const { id, v } of index ) {
		currentIds.add( id );
		if (
			! ( id in simperiumState.notifications && v !== simperiumState.notifications[ id ].version )
		) {
			continue;
		}

		const request = fetch(
			`https://api.simperium.com/1/victims-markets-c61/note20/i/${ id }/v/${ v }`,
			{
				headers: { 'X-Simperium-Token': token },
			}
		)
			.then( ( r ) => r.json() )
			.then( ( data ) => {
				simperiumState.notifications[ id ] = { id, version: v, data };
				port.postMessage( [ 'add', id, data ] );
			} );

		pendingIds.push( request );
	}

	for ( const id in simperiumState.notifications ) {
		if ( ! currentIds.has( id ) ) {
			port.postMessage( [ 'delete', id ] );
		}
	}

	await Promise.all( pendingIds );

	const tryFetch = ( ...args ) => {
		try {
			return fetch( ...args );
		} catch ( e ) {
			return null;
		}
	};

	const metaLoop = async () => {
		const changes = tryFetch();
	};

	const notificationsLoop = async () => {
		const changes = await fetch(
			`https://api.simperium.com/1/victims-markets-c61/note20/changes?cv=${ simperiumState.currentCv }`,
			{ headers: { 'X-Simperium-Token': token } }
		);

		if ( null === changes ) {
			setTimeout( notificationsLoop, 50 );
			return;
		}

		for ( const change in changes ) {
			switch ( change.o ) {
				case '-':
					delete simperiumState.notifications[ change.id ];
					port.postMessage( [ 'delete', change.id ] );
					break;

				case 'M':
					console.log( `Change for ${ change.id }` );
					console.log( { change } );
					break;
			}
		}

		simperiumState.currentCv = setTimeout( notificationsLoop, 50 );
	};

	notificationsLoop();
	metaLoop();
};

const connectToSimperium = () => {
	const token = localStorage.getItem( 'simperium-token' );
	if ( null === token ) {
		return null;
	}

	const persistedState = localStorage.getItem( 'simperium-state' );
	if ( null !== persistedState ) {
		simperiumState = JSON.parse( persistedState );
	}

	const { port1: clientPort, port2: loopPort } = new MessageChannel();

	simperiumLoop( token, loopPort );

	return clientPort;
};

connectToSimperium();

function main() {
	// subscribe if possible
	if ( ! this.subscribed && ! this.subscribing ) {
		if ( this.subscribeTry < this.subscribeTries ) {
			debug( 'main: trying to subscribe' );
			this.subscribing = true;
			subscribeToNoteStream( pinghubCallback.bind( this ) );
		} else if ( this.subscribeTry === this.subscribeTries ) {
			const sub_retry_ms = 120000;
			debug( 'main: polling until next subscribe attempt', 'sub_retry_ms =', sub_retry_ms );
			setTimeout( () => {
				this.subscribeTry = 0;
			}, sub_retry_ms );
		}
		this.subscribeTry++;
	}

	// subscribers call main() when the subscription delivers a message
	const notes = getAllNotes( store.getState() );
	if (
		notes.length &&
		this.subscribed &&
		this.listLoaded &&
		! this.mayHaveMissedNotes &&
		! this.inbox.length
	) {
		return debug( 'main: subscribed, no new messages; sleeping' );
	}

	// schedule the next call to main()
	this.reschedule();

	// nobody's looking. take a nap until they return.
	if ( ! this.isVisible ) {
		return debug( 'main: not visible. sleeping.' );
	}

	if ( this.waitingForRetryLoad ) {
		// Live updates can't load the list either: a push would ask for the same slow notes.
		// The list "Try again" loads includes the notes they announced.
		this.inbox = [];
		debug( 'main: the list was cut before it loaded; waiting for "Try again"' );
	} else if ( this.inbox.length === 1 && this.inbox[ 0 ].action === 'push' ) {
		const message = this.inbox[ 0 ];
		debug(
			'main: have one push message with note_id, calling getNote(%d)',
			message.note_id,
			this.inbox
		);
		this.inbox = [];
		this.getNote( message.note_id, message );
		// A push only announces its own note, so the notes whose push was lost still need the check.
		if ( this.mayHaveMissedNotes ) {
			this.getNotesList( { fromPanel: this.isShowing } );
		}
	} else if ( this.inbox.length ) {
		const messages = this.inbox;
		debug( 'main: have messages, calling getNotes', messages );
		this.inbox = [];
		this.getNotes( undefined, messages );
	} else if ( ! notes.length ) {
		debug( 'main: no notes in local cache, calling getNotes' );
		this.getNotes();
	} else {
		debug( 'main: polling, have notes in local cache, calling getNotesList' );
		// With the panel open this is the panel's check, which loading older notes waits for.
		this.getNotesList( { fromPanel: this.isShowing } );
	}
}

function reschedule( refresh_ms ) {
	if ( ! refresh_ms ) {
		refresh_ms = settings.refresh_ms;
	}
	if ( this.timeout ) {
		clearTimeout( this.timeout );
		this.timeout = false;
	}
	// Live updates only announce new notes, so they can't bring back a list that
	// never loaded, or notes whose push was lost: keep polling until the list has
	// loaded and, after a dropped connection, been checked again.
	if ( this.subscribed && this.listLoaded && ! this.mayHaveMissedNotes ) {
		debug( 'reschedule', 'subscribed; not polling' );
	} else {
		debug( 'reschedule', 'refresh_ms =', refresh_ms );
		this.timeout = setTimeout( main.bind( this ), refresh_ms );
	}
}

function pinghubCallback( err, event ) {
	const responseType = event?.response?.type;

	this.subscribing = false;

	// WebSocket error: costs one try
	if ( err || ! responseType || responseType === 'error' ) {
		debug( 'pinghubCallback: error', 'err =', err );
		if ( this.subscribed ) {
			this.mayHaveMissedNotes = true;
		}
		this.subscribed = false;
	} else if ( responseType === 'open' ) {
		// WebSocket connected: stop polling
		debug( 'pinghubCallback: connected', event.response );
		this.subscribeTry = 0;
		this.subscribed = true;
		this.connectionId++;
		if ( this.mayHaveMissedNotes ) {
			this.main();
		}
	} else if ( responseType === 'close' ) {
		// WebSocket disconnected: have another try
		debug( 'pinghubCallback: disconnected', event.response );
		this.subscribeTry = 0;
		if ( this.subscribed ) {
			this.mayHaveMissedNotes = true;
		}
		this.subscribed = false;
	} else if ( responseType === 'message' ) {
		// WebSocket message: add to inbox, call main() to trigger API call
		const receivedAt = Date.now();
		const wasVisibleAtReceipt = this.isVisible;
		let message = true;
		try {
			message = JSON.parse( event?.response?.data );
		} catch ( e ) {}
		this.inbox.push(
			message && typeof message === 'object' && ! Array.isArray( message )
				? { ...message, receivedAt, wasVisibleAtReceipt }
				: message
		);
		debug( 'pinghubCallback: received message', event.response, 'this.inbox =', this.inbox );
		this.main();
	} else {
		// Missed case?
		debug( 'pinghubCallback: unknown event.response.type', event.response );
		throw new Error(
			'notifications:rest-client:pinghubCallback unknown event.response.type: ' + responseType
		);
	}

	this.reschedule();
}

/**
 * Fetches one note into the store.
 * @param {number} note_id
 * @param {Object} [livePushMessage] the push message that announced the note
 * @returns {Promise<boolean|undefined>} whether the server returned the note, or undefined when
 *   the request failed in a way that doesn't say, such as a network or server error
 */
function getNote( note_id, livePushMessage ) {
	// initialize the list if it's empty
	if ( this.noteList.length === 0 ) {
		this.getNotes();
	}

	const parameters = {
		fields: getNoteFields.call( this ),
	};

	const requestedAt = Date.now();
	let resolveFound;
	const found = new Promise( ( resolve ) => ( resolveFound = resolve ) );

	fetchNote( note_id, parameters, ( error, data ) => {
		if ( error ) {
			reportRequestError( 'load-note', error, {
				request: 'getNote',
				note_id,
				status: error.status,
				code: error.error,
			} );
			const isClientError = error.status >= 400 && error.status < 500 && error.status !== 429;
			resolveFound( isClientError ? false : undefined );
			return;
		}
		// The server answers with no notes for one it no longer has, so stop asking.
		if (
			! data.notes.length &&
			getStoredNotes( store.getState() ).noteReads[ note_id ] === false
		) {
			store.dispatch( actions.notes.resetLocalRead( note_id ) );
		}
		const previousNotes = getAllNotes( store.getState() );
		store.dispatch( actions.notes.addNotes( data.notes, requestedAt ) );
		ready.call( this, getLiveFollowCandidates( data.notes, [ livePushMessage ], previousNotes ) );
		resolveFound( data.notes.length > 0 );
	} );

	return found;
}

function finishNotesRequest() {
	this.notesRequest = null;
	if ( ! this.pendingNotesRequest ) {
		return;
	}

	// Let the current response finish updating the cache or start a full refresh.
	queueMicrotask( () => {
		if ( this.notesRequest || ! this.pendingNotesRequest ) {
			return;
		}
		const request = this.pendingNotesRequest;
		this.pendingNotesRequest = null;
		if ( this.isVisible && this.isShowing ) {
			request.call( this );
		}
	} );
}

/**
 * Fetch notes from the server.
 *
 * Without `before` this refreshes the top window and treats the response as
 * authoritative, pruning notes the server no longer returns. With `before`
 * (UNIX epoch seconds) it pages older notes in additively for load-more and
 * never prunes, since an older slice isn't a superset of what's loaded.
 *
 * A list check that found changes passes what it saw: `listSignature`, its id/hash list, and
 * `staleIds`, the loaded notes that are no longer in its window, removed with the head's own
 * stale notes unless the head comes back cut before the server built anything.
 */
function getNotes( before, livePushMessages = [], { listSignature = null, staleIds = [] } = {} ) {
	if ( this.notesRequest ) {
		return;
	}
	this.notesRequest = before ? 'older' : 'head';

	const notes = getAllNotes( store.getState() );
	// Cap older pages by this view's own loaded count (`noteList`), matching
	// hasMoreNotes — a filtered fetch can inflate the shared store, which would
	// otherwise shrink the request to zero while the view still has a gap.
	const loaded = this.noteList.length || notes.length;

	const parameters = {
		fields: getNoteFields.call( this ),
		// Older pages request what's left under the cap, plus one for the anchor an
		// inclusive `before` echoes back (de-duped below); the no-`before` refresh
		// requests a small fixed head window.
		number: before
			? Math.min( settings.increment_limit, settings.max_limit - loaded + 1 )
			: settings.initial_limit,
		locale: this.locale,
	};
	if ( before ) {
		parameters.before = before;
	}

	// Show the loading state while paging older notes (`before`) and until the
	// first head window has filled; a steady-state background poll stays silent.
	if ( before || notes.length < settings.initial_limit ) {
		store.dispatch( actions.ui.loadNotes() );
	}

	const requestedAt = Date.now();
	const tracksSurface = getTracksSurface();
	const connection = this.subscribed ? this.connectionId : null;

	listNotes( parameters, ( error, data ) => {
		finishNotesRequest.call( this );

		if ( error ) {
			if ( before ? ! this.loadMoreBackoff.all : this.retries === 0 ) {
				reportRequestError( before ? 'load-more' : 'load', error, {
					request: 'getNotes',
					before: before ?? null,
					retries: this.retries,
					status: error.status,
					code: error.error,
				} );
			}
			// Load-more: clear the spinner, leave state untouched; retry after a backoff.
			if ( before ) {
				scheduleLoadMoreRetry.call( this, 'all' );
				store.dispatch( actions.ui.loadedNotes() );
				return;
			}
			/*
			 * Something failed, so try again and reset the local noteList copy.
			 * We might have optimistically modified it when we last compared it
			 * to the server, but there's been a failure here so resetting it
			 * will force a full refresh.
			 */
			this.retries = this.retries + 1;
			const backoff_ms = Math.min(
				settings.refresh_ms * ( this.retries + 1 ),
				settings.max_refresh_ms
			);
			debug( 'getNotes error, using backoff_ms=%d', backoff_ms );
			this.noteList = [];
			if ( this.listLoaded ) {
				store.dispatch( actions.ui.loadedNotes() );
			} else {
				store.dispatch( actions.ui.loadNotesFailed() );
			}
			this.reschedule( backoff_ms );
			return;
		}

		// The server stopped building the list before it reached the end, to stay within
		// the request's time or memory limits. Notes past the last one returned were never
		// looked at, so the page doesn't end the list or say anything about them.
		const incomplete = !! data.incomplete;
		const previousNotes = getAllNotes( store.getState() );

		if ( ! before ) {
			// While the server still lists the same notes, checks don't ask for a head it cut
			// again (see getNotesList()).
			this.cutHeadList = incomplete
				? { list: listSignature, built: getListSignature( data.notes ) }
				: null;
			// A head answers a person who opened the panel while it was in flight.
			this.listCheckAskedByUser = false;

			// A head cut before the server built anything, with no list loaded yet or nothing
			// left to show, can't be shown or paged from. It fails like a failed first load,
			// but isn't retried on its own: asking again would build the same slow notes.
			if ( incomplete && ! data.notes.length && ( ! this.listLoaded || ! previousNotes.length ) ) {
				this.listLoaded = false;
				this.noteList = [];
				this.waitingForRetryLoad = true;
				store.dispatch( actions.ui.loadNotesFailed() );
				return;
			}
			this.waitingForRetryLoad = false;
		}

		if ( ! before && ! this.listLoaded ) {
			this.listLoaded = true;
			// Stop the polling that retried the first load, now live updates can take over.
			if ( this.subscribed ) {
				this.reschedule();
			}
		}
		store.dispatch( actions.ui.loadedNotes() );

		let removedIds = [];
		if ( before ) {
			// Stop when an older page adds nothing new (an inclusive `before` can
			// echo back just the anchor). Compare against the view's own window so
			// a note already cached by a filtered fetch still counts as new.
			const viewNotes = this.noteList.length ? this.noteList : getAllNotes( store.getState() );
			const knownIds = new Set( viewNotes.map( ( n ) => n.id ) );
			if ( ! data.notes.some( ( n ) => ! knownIds.has( n.id ) ) ) {
				if ( incomplete ) {
					this.loadMoreStalledAt.all = viewNotes[ viewNotes.length - 1 ]?.id;
				} else {
					this.allNotesLoaded = true;
				}
			}
		} else if ( data.notes.length || ! incomplete ) {
			// Prune only within the head window: drop notes missing from it that
			// are newer than the oldest one returned; keep older paged-in notes. On a
			// cut page these are still the rows the server looked at before it stopped,
			// except notes from the same second as the oldest one returned: rows are
			// ordered by time alone, so those can sit past the stop.
			const headFloor = data.notes.length
				? Date.parse( data.notes[ data.notes.length - 1 ].timestamp )
				: -Infinity;
			const newIds = new Set( data.notes.map( ( n ) => n.id ) );
			const stale = getAllNotes( store.getState() )
				.filter( ( n ) => {
					const time = Date.parse( n.timestamp );
					return (
						( ( incomplete ? time > headFloor : time >= headFloor ) ||
							staleIds.includes( n.id ) ) &&
						! newIds.has( n.id )
					);
				} )
				.map( ( n ) => n.id );
			// Skip pruning while a server-side filter is active: the filtered fetch
			// loads notes outside this top window, and pruning would remove them
			// from under the filtered view. Pruning resumes on the unfiltered tab.
			if ( stale.length && ! this.filter ) {
				this.allNotesLoaded = false;
				store.dispatch( actions.notes.removeNotes( stale ) );
				removedIds = stale;
			}
		}

		// Short page (fewer than requested) means the server has nothing more, even after a
		// prune above reopened paging.
		if ( data.notes.length < parameters.number && ! incomplete ) {
			this.allNotesLoaded = true;
		}

		// The lightweight id/hash list the polling diff compares against.
		const pageList = data.notes.map( ( { id, note_hash } ) => ( { id, note_hash } ) );
		if ( before ) {
			// An older page appends to the window, de-duped so the anchor an inclusive
			// `before` echoes back isn't double-counted.
			const known = new Set( this.noteList.map( ( n ) => n.id ) );
			this.noteList = this.noteList.concat( pageList.filter( ( n ) => ! known.has( n.id ) ) );
			delete this.loadMoreBackoff.all;
			trackLoadMore(
				'all',
				this.noteList.length,
				! incomplete && ! this.hasMoreNotes( 'all' ),
				tracksSurface
			);
		} else {
			// Merge the head over the window, keeping the older paged-in tail. After a cut
			// page, the list check may have recorded ids and hashes that were never fetched:
			// keep the hash of the note in the store and leave out ids that aren't there, so
			// the next check finds them changed or missing.
			const headIds = new Set( pageList.map( ( n ) => n.id ) );
			const removed = new Set( removedIds );
			const storedHashes = incomplete
				? new Map( previousNotes.map( ( n ) => [ n.id, n.note_hash ] ) )
				: null;
			const tail = this.noteList
				.filter(
					( n ) =>
						! headIds.has( n.id ) &&
						! removed.has( n.id ) &&
						( ! storedHashes || storedHashes.has( n.id ) )
				)
				.map( ( n ) => ( storedHashes ? { id: n.id, note_hash: storedHashes.get( n.id ) } : n ) );
			this.noteList = pageList.concat( tail );
		}

		store.dispatch( actions.notes.addNotes( data.notes, requestedAt ) );
		this.updateLastSeenTime( Number( data.last_seen_time ) );

		this.retries = 0;
		// A cut head didn't see every note in the list, so it doesn't count as a check.
		if ( ! before && ! incomplete ) {
			listChecked.call( this, connection );
		}
		ready.call( this, getLiveFollowCandidates( data.notes, livePushMessages, previousNotes ) );

		// New notes arriving via polling/push land in the shared store but not in
		// the active filter's id list. Refresh that list so a filtered view (e.g.
		// Unread) reflects new arrivals live instead of only on re-entry.
		if ( this.filter ) {
			this.getFilteredNotes();
		}
	} );
}

function getNotesList( { fromPanel = false, askedByUser = false } = {} ) {
	// The person opened the panel or came back to the page (see setVisibility()).
	askedByUser = askedByUser || this.openingPanel;
	const notes = getAllNotes( store.getState() );
	// make sure we have some notes before we run this
	if ( ! notes.length || this.waitingForRetryLoad ) {
		return;
	}

	if ( this.notesRequest ) {
		// The check in flight, or the next one, answers for the person.
		this.listCheckAskedByUser = this.listCheckAskedByUser || askedByUser;
		return;
	}
	askedByUser = askedByUser || this.listCheckAskedByUser;
	this.listCheckAskedByUser = false;
	this.notesRequest = fromPanel ? 'panel-check' : 'head';

	const parameters = {
		fields: 'id,note_hash',
		number: settings.initial_limit,
	};

	const requestedAt = Date.now();
	const connection = this.subscribed ? this.connectionId : null;
	listNotes( parameters, ( error, data ) => {
		debug( 'getNotesList callback:', error, data );
		finishNotesRequest.call( this );
		if ( error ) {
			if ( this.retries === 0 ) {
				reportRequestError( 'refresh', error, {
					request: 'getNotesList',
					retries: this.retries,
					status: error.status,
					code: error.error,
				} );
			}
			this.retries = this.retries + 1;
			const backoff_ms = Math.min(
				settings.refresh_ms * ( this.retries + 1 ),
				settings.max_refresh_ms
			);
			debug( 'getNotesList error, using backoff_ms=%d', backoff_ms );
			// Notes from a filtered tab or a push can start this poll before the list
			// ever loaded. Its failure then ends a "Try again" like getNotes' does.
			if ( ! this.listLoaded ) {
				store.dispatch( actions.ui.loadNotesFailed() );
			}
			return this.reschedule( backoff_ms );
		}

		this.retries = 0;
		this.nextPanelRefreshAt = requestedAt + settings.panel_refresh_min_ms;

		/* Compare list of notes from server to local copy */
		const [ localIds, localHashes ] = [
			this.noteList.map( ( note ) => note.id ),
			this.noteList.map( ( note ) => note.note_hash ),
		];
		const [ serverIds, serverHashes ] = [
			data.notes.map( ( note ) => note.id ),
			data.notes.map( ( note ) => note.note_hash ),
		];
		const serverHasChanges =
			serverIds.some( ( sId ) => ! localIds.includes( sId ) ) ||
			serverHashes.some( ( sHash ) => ! localHashes.includes( sHash ) );

		// The last head refresh was cut before it reached all of these notes, and the server
		// still lists the same ones: asking again would build the same slow notes. Wait for
		// the list to change, or for the person to open the panel.
		const listSignature = getListSignature( data.notes );
		askedByUser = askedByUser || this.listCheckAskedByUser;
		this.listCheckAskedByUser = false;
		if ( serverHasChanges && ! askedByUser && isListOfCutHead( this.cutHeadList, listSignature ) ) {
			this.cutHeadList = { ...this.cutHeadList, list: listSignature };
			this.updateLastSeenTime( Number( data.last_seen_time ) );
			listChecked.call( this, connection );
			return ready.call( this );
		}

		// Prune only within the polled head window: a local note is stale only if
		// it sits at or above the oldest returned id yet is missing. Older paged-in
		// notes are kept. (No timestamps here, so the edge is by id position.)
		const serverIdSet = new Set( serverIds );
		const oldestServerId = serverIds[ serverIds.length - 1 ];
		const boundary = this.noteList.findIndex( ( note ) => note.id === oldestServerId );
		const headLocal =
			boundary >= 0
				? this.noteList.slice( 0, boundary + 1 )
				: this.noteList.slice( 0, serverIds.length );
		const notesToRemove = headLocal
			.map( ( note ) => note.id )
			.filter( ( id ) => ! serverIdSet.has( id ) );

		// Don't prune while a filter is active: the filtered view shares this cache,
		// and a note that fell out of the unfiltered window could be dropped from it
		// (mirrors getNotes()). The shifted window otherwise means load-more should
		// re-page these, so clear allNotesLoaded. When the head is fetched next, it
		// prunes them once it's back, so a head the server cuts empty doesn't empty the list.
		const pruneNow = notesToRemove.length && ! this.filter && ! serverHasChanges;
		if ( pruneNow ) {
			this.allNotesLoaded = false;
			store.dispatch( actions.notes.removeNotes( notesToRemove ) );
		}

		// Merge the head over the window, keeping the older paged-in tail.
		const removed = new Set( pruneNow ? notesToRemove : [] );
		const tail = this.noteList.filter(
			( note ) => ! serverIdSet.has( note.id ) && ! removed.has( note.id )
		);
		this.noteList = data.notes.concat( tail );
		this.updateLastSeenTime( Number( data.last_seen_time ) );

		// Clean out stored reply texts that are older than a day
		repliesCache.cleanup();

		/* Grab updates/changes from server if they exist */
		if ( serverHasChanges ) {
			return this.getNotes( undefined, [], {
				listSignature,
				staleIds: this.filter ? [] : notesToRemove,
			} );
		}
		// Older pages have since loaded the notes the cut head missed, so any change from here
		// on is new.
		this.cutHeadList = null;
		listChecked.call( this, connection );
		return ready.call( this );
	} );
}

function getListSignature( notes ) {
	return notes.map( ( note ) => `${ note.id }:${ note.note_hash }` ).join();
}

// Whether a list check found the list behind the last head the server cut. With no check
// before that head, as on a first load, it is the list that starts with the notes the head
// returned: a new or changed note at the top changes that start.
function isListOfCutHead( cutHead, listSignature ) {
	if ( ! cutHead ) {
		return false;
	}
	if ( cutHead.list !== null ) {
		return listSignature === cutHead.list;
	}
	return (
		!! cutHead.built &&
		( listSignature === cutHead.built || listSignature.startsWith( `${ cutHead.built },` ) )
	);
}

/**
 * Records that a request found the list's head up to date: a list check that found no
 * changes, or a refresh of the head. One sent on the current connection also sees the notes
 * whose push was lost while live updates were disconnected; one sent earlier can't.
 * @param {number|null} connection The `connectionId` the request was sent on, or null if it
 *   was sent while disconnected.
 */
function listChecked( connection ) {
	if ( this.mayHaveMissedNotes && this.subscribed && connection === this.connectionId ) {
		this.mayHaveMissedNotes = false;
		this.reschedule();
	}
}

/**
 * Set the active tab and (re)fetch its filtered notes.
 *
 * Pass a tab name such as `'unread'` (see getFilters); `'all'` is the unfiltered
 * list. For a filtered tab this kicks off a fetch; the tab's cached id list is
 * kept (never cleared here) so a revisit shows its last result while the fetch
 * refreshes it in the background.
 * @param {string} filterName Name of the tab to activate.
 */
function setFilter( filterName ) {
	this.filterName = filterName ?? 'all';
	this.filter = getFilters()[ this.filterName ]?.query ?? null;
	// Switching to a tab lets it try a stalled older page once more.
	delete this.loadMoreStalledAt[ this.filterName ];

	if ( this.filter && this.isVisible ) {
		this.getFilteredNotes();
	}

	resumeLoadMoreRetry.call( this );
}

/**
 * Fetch notes matching the active filter from the server.
 *
 * Content is added to the shared `allNotes` store (never removed here); the
 * server's answer for which notes belong to the view is kept as an ordered id
 * list (`filteredNoteIds`) that the active filtered tab renders looked up in
 * the store.
 */
function getFilteredNotes( before ) {
	if ( ! this.filter || this.gettingFilteredNotes ) {
		return;
	}
	this.gettingFilteredNotes = true;
	// Tag this fetch's dispatches and cache writes with the tab it was made for,
	// stable even if the active tab changes mid-flight.
	const filter = this.filter;
	const key = this.filterName;

	const filteredIds = getFilteredNoteIds( store.getState(), key ) ?? [];

	const parameters = {
		fields: getNoteFields.call( this ),
		// No `before`: re-request a small fixed head window. With it: page an older
		// slice, capped to what's left under max_limit plus one for the anchor an
		// inclusive `before` echoes back (de-duped below).
		number: before
			? Math.min( settings.increment_limit, settings.max_limit - filteredIds.length + 1 )
			: settings.initial_limit,
		locale: this.locale,
		...filter,
	};
	if ( before ) {
		parameters.before = before;
	}

	// Loading state on a tab's first-ever fetch (the full-panel spinner shows while
	// it has no cached list yet) and while paging older notes (`before` → the
	// list's load-more indicator); a refresh over a cached list stays silent so the
	// previous result keeps showing.
	if ( before || getFilteredNoteIds( store.getState(), key ) === undefined ) {
		store.dispatch( actions.ui.loadNotes( { filter: key } ) );
	}

	const requestedAt = Date.now();
	const tracksSurface = getTracksSurface();

	listNotes( parameters, ( error, data ) => {
		this.gettingFilteredNotes = false;

		// A tab switch while this was in flight left the newly-active tab's own
		// fetch skipped (this request held the lock); run it once we're done. Its
		// cached list, if any, keeps showing meanwhile. Same for a refresh that
		// refreshFilteredNotes() asked for in the meantime.
		const activeTabNeedsFetch =
			this.filter && this.isVisible && ( this.filterName !== key || this.filteredRefreshPending );
		// A refresh asked for while the page is hidden waits for setVisibility().
		this.filteredRefreshPending = this.filteredRefreshPending && !! this.filter && ! this.isVisible;

		if ( error ) {
			if ( ! before || ! this.loadMoreBackoff[ key ] ) {
				reportRequestError( 'load-filter', error, {
					request: 'getFilteredNotes',
					before: before ?? null,
					status: error.status,
					code: error.error,
				} );
			}
			if ( before ) {
				scheduleLoadMoreRetry.call( this, key );
			}
			const isFirstLoad = ! before && getFilteredNoteIds( store.getState(), key ) === undefined;
			if ( isFirstLoad ) {
				store.dispatch( actions.ui.loadNotesFailed( { filter: key } ) );
			} else {
				store.dispatch( actions.ui.loadedNotes( { filter: key } ) );
			}
			if ( activeTabNeedsFetch ) {
				this.getFilteredNotes();
			}
			return;
		}

		// See getNotes(): a cut page doesn't end the list, and rows past it were never looked at.
		const incomplete = !! data.incomplete;

		// A head cut before it built anything, on a tab with nothing loaded, leaves nothing to
		// show or page from.
		if (
			! before &&
			incomplete &&
			! data.notes.length &&
			! getFilteredNoteIds( store.getState(), key )?.length
		) {
			store.dispatch( actions.ui.loadNotesFailed( { filter: key } ) );
			if ( activeTabNeedsFetch ) {
				this.getFilteredNotes();
			}
			return;
		}

		store.dispatch( actions.notes.addNotes( data.notes, requestedAt ) );

		// Apply the response to the tab it was fetched for (`key`), never the tab
		// that happens to be active now. A response that lands after a switch away
		// and back is still that tab's data, so it's stored and shown — not dropped.
		const pageIds = data.notes.map( ( note ) => note.id );
		if ( before ) {
			// Append the older page to the view's id list, de-duped — a filtered
			// fetch can return notes an earlier page already loaded.
			const current = getFilteredNoteIds( store.getState(), key ) ?? [];
			const known = new Set( current );
			const fresh = pageIds.filter( ( id ) => ! known.has( id ) );
			const appended = current.concat( fresh );
			store.dispatch( actions.notes.setFilteredNoteIds( key, appended ) );

			// More only while the page is full, adds new ids (an inclusive
			// `before` can echo the anchor), and the list is under the cap. A cut page
			// isn't the end; one that added nothing stops paging at its anchor.
			this.filteredHasMore[ key ] =
				( incomplete || ( fresh.length > 0 && data.notes.length >= parameters.number ) ) &&
				appended.length < settings.max_limit;
			if ( incomplete && ! fresh.length ) {
				this.loadMoreStalledAt[ key ] = current[ current.length - 1 ];
			}

			delete this.loadMoreBackoff[ key ];
			trackLoadMore(
				key,
				appended.length,
				! incomplete && ! this.filteredHasMore[ key ],
				tracksSurface
			);
		} else {
			// Merge the head over the list, keeping the older paged-in tail. Drop
			// within-head ids the server no longer returns (read/deleted elsewhere).
			const current = getFilteredNoteIds( store.getState(), key ) ?? [];
			const serverIdSet = new Set( pageIds );
			const oldestServerId = pageIds[ pageIds.length - 1 ];
			const boundary = current.findIndex( ( id ) => id === oldestServerId );
			const tail = incomplete
				? getUnreachedIds( current, data.notes, serverIdSet )
				: ( boundary >= 0
						? current.slice( boundary + 1 )
						: current.slice( pageIds.length )
					).filter( ( id ) => ! serverIdSet.has( id ) );
			const merged = pageIds.concat( tail );
			store.dispatch( actions.notes.setFilteredNoteIds( key, merged ) );

			// First page: a full or cut head implies more older notes. Later refreshes keep
			// the load-more exhaustion state instead of resetting it from the head.
			this.filteredHasMore[ key ] =
				( current.length === 0
					? data.notes.length >= parameters.number || incomplete
					: this.filteredHasMore[ key ] ) && merged.length < settings.max_limit;
		}

		// Clear loading only after the notes and ids are in the store, so the list
		// never flashes empty between "loaded" and the ids landing.
		store.dispatch( actions.ui.loadedNotes( { filter: key } ) );

		if ( activeTabNeedsFetch ) {
			this.getFilteredNotes();
		}
	} );
}

/**
 * The cached ids of a filtered tab that a cut head page may not have reached: those not newer
 * than its oldest note, or all of them when it is empty. The server looked at every row newer
 * than that note, so a cached id in that range that the page left out no longer belongs to
 * the tab. Rows are ordered by time alone, so one from the same second may sit past the stop.
 * @param {number[]} cachedIds The tab's ids before the page, newest first.
 * @param {Object[]} pageNotes The notes the page returned, newest first.
 * @param {Set<number>} pageIds The ids of `pageNotes`.
 * @returns {number[]} The cached ids to keep after the page's, newest first.
 */
function getUnreachedIds( cachedIds, pageNotes, pageIds ) {
	const oldest = pageNotes[ pageNotes.length - 1 ];
	if ( ! oldest ) {
		return cachedIds;
	}
	const floor = Date.parse( oldest.timestamp );
	const { allNotes } = getStoredNotes( store.getState() );
	return cachedIds.filter(
		( id ) => ! pageIds.has( id ) && ! ( Date.parse( allNotes[ id ]?.timestamp ) > floor )
	);
}

/**
 * Refresh the active filtered tab after a change made here.
 *
 * Unlike getFilteredNotes(), a call made while a fetch is in flight is not
 * dropped: the refresh runs once that fetch is done, so its result includes
 * the change.
 */
function refreshFilteredNotes() {
	if ( this.gettingFilteredNotes ) {
		this.filteredRefreshPending = true;
		return;
	}
	this.getFilteredNotes();
}

/**
 * Matches live push messages to hydrated follow notes and suppresses identical cached snapshots.
 */
function getLiveFollowCandidates( notes, pushMessages = [], previousNotes = [] ) {
	const previousNotesById = new Map( previousNotes.map( ( note ) => [ String( note.id ), note ] ) );
	const pushesByNoteId = new Map();

	pushMessages.forEach( ( message ) => {
		if (
			message?.action !== 'push' ||
			typeof message.wasVisibleAtReceipt !== 'boolean' ||
			! Number.isSafeInteger( message.receivedAt ) ||
			( typeof message.note_id !== 'number' && typeof message.note_id !== 'string' ) ||
			String( message.note_id ).length === 0
		) {
			return;
		}

		const key = String( message.note_id );
		const previous = pushesByNoteId.get( key );
		if ( ! previous || message.receivedAt < previous.receivedAt ) {
			pushesByNoteId.set( key, message );
		}
	} );

	return Array.from( pushesByNoteId.values() )
		.sort( ( a, b ) => a.receivedAt - b.receivedAt )
		.flatMap( ( message ) => {
			const note = notes.find( ( item ) => String( item.id ) === String( message.note_id ) );
			const targetSiteId = note?.type === 'follow' ? note.meta?.ids?.site : undefined;
			if ( ! Number.isSafeInteger( targetSiteId ) || targetSiteId <= 0 ) {
				return [];
			}

			const previousNote = previousNotesById.get( String( note.id ) );
			if (
				previousNote?.note_hash !== undefined &&
				previousNote.note_hash !== null &&
				note.note_hash !== undefined &&
				note.note_hash !== null &&
				previousNote.note_hash === note.note_hash
			) {
				return [];
			}

			return [
				{
					targetSiteId,
					type: 'follow',
					receivedAt: message.receivedAt,
					wasVisibleAtReceipt: message.wasVisibleAtReceipt,
				},
			];
		} );
}

function ready( subscriberNotifications = [] ) {
	const notes = getAllNotes( store.getState() );

	const newNotes = notes.filter(
		( note ) => Date.parse( note.timestamp ) / 1000 > this.lastSeenTime
	);

	let newNoteCount = newNotes.length;

	if ( ! this.firstRender && this.lastSeenTime === 0 ) {
		newNoteCount = 0;
	}

	const latestType = notes.slice( -1 )[ 0 ]?.type ?? null;
	store.dispatch( {
		type: 'APP_RENDER_NOTES',
		newNoteCount,
		latestType,
		...( subscriberNotifications.length && { subscriberNotifications } ),
	} );

	this.firstRender = false;
}

/**
 * Update lastSeenTime in object instance, localStorage, and remote database.
 * Advance this.lastSeenTime to proposedTime or the latest visible note time.
 * If the timestamp comes from a note, update the remote database.
 * @param {number} proposedTime A proposed update to our lastSeenTime timestamp
 * @param {boolean} fromStorage Whether this call is from handleStorageEvent
 * @returns {boolean} whether or not we will update our lastSeenTime value
 */
function updateLastSeenTime( proposedTime, fromStorage ) {
	let fromNote = false;
	let mostRecentNoteTime = 0;

	// Make sure we aren't getting milliseconds
	// The check time is Aug 8, 2005 in ms
	if ( proposedTime > 1123473600000 ) {
		proposedTime = proposedTime / 1000;
	}

	debug( 'updateLastSeenTime 0', {
		proposedTime: proposedTime,
		fromStorage: fromStorage,
		lastSeenTime: this.lastSeenTime,
	} );

	// Event was triggered by another tab's localStorage.setItem; ignore localStorage and remote.
	if ( fromStorage ) {
		if ( proposedTime <= this.lastSeenTime ) {
			return false;
		}
		this.lastSeenTime = proposedTime;
		return true;
	}

	const notes = getAllNotes( store.getState() );
	if ( notes.length ) {
		mostRecentNoteTime = Date.parse( notes[ 0 ].timestamp ) / 1000;
	}

	debug( 'updateLastSeenTime 1', {
		proposedTime: proposedTime,
		showing: this.isShowing,
		visible: this.isVisible,
		lastSeenTime: this.lastSeenTime,
		mostRecentNoteTime: mostRecentNoteTime,
	} );

	// Advance proposedTime to the latest visible note time.
	if ( this.isShowing && this.isVisible && mostRecentNoteTime > proposedTime ) {
		proposedTime = mostRecentNoteTime;
		fromNote = true;
	}

	debug( 'updateLastSeenTime 2', {
		proposedTime: proposedTime,
		fromNote: fromNote,
		oldNews: proposedTime <= this.lastSeenTime,
	} );

	// Ignore old news.
	if ( proposedTime <= this.lastSeenTime ) {
		return false;
	}

	this.lastSeenTime = proposedTime;

	try {
		localStorage.setItem( 'notesLastMarkedSeen', this.lastSeenTime );
	} catch ( e ) {}

	// Update the database only if an unseen note has become visible.
	if ( fromNote ) {
		debug( 'updateLastSeenTime 3', this.lastSeenTime );
		sendLastSeenTime( this.lastSeenTime ).catch( ( error ) => reportRequestError( 'seen', error ) );
	}

	return true;
}

function refreshNotes() {
	if ( this.subscribed ) {
		if ( this.inbox.length ) {
			this.main();
		}
		return;
	}
	debug( 'Refreshing notes...' );

	getNotesList.call( this );
}

function handleStorageEvent( event ) {
	// Both event and its key property should exist.
	if ( ! event?.key ) {
		return;
	}

	if ( event.key === 'notesLastMarkedSeen' ) {
		try {
			const lastSeenTime = Number( event.newValue );
			if ( updateLastSeenTime.call( this, lastSeenTime, true ) ) {
				store.dispatch( {
					type: 'APP_RENDER_NOTES',
					newNoteCount: 0,
				} );
			}
		} catch ( e ) {}
		return;
	}

	if ( 'note_read_status_' === event.key.substring( 0, 17 ) ) {
		const noteId = parseInt( event.key.slice( 17 ), 10 );

		if ( event.newValue === '1' ) {
			return store.dispatch( actions.notes.readNote( noteId ) );
		}
		if ( event.newValue === '0' ) {
			return store.dispatch( actions.notes.unreadNote( noteId ) );
		}
	}
}

/**
 * Hold load-more on a tab for a growing backoff after one of its pages failed, then retry it.
 * @param key The tab the failed page was fetched for.
 */
function scheduleLoadMoreRetry( key ) {
	const retries = ( this.loadMoreBackoff[ key ]?.retries ?? 0 ) + 1;
	const backoff_ms = Math.min( settings.refresh_ms * retries, settings.max_refresh_ms );
	this.loadMoreBackoff[ key ] = { retries, retryAt: Date.now() + backoff_ms };
	resumeLoadMoreRetry.call( this );
}

/**
 * Arm the retry timer for the active tab's failed page, if it has one, while notifications are showing and visible.
 */
function resumeLoadMoreRetry() {
	clearTimeout( this.loadMoreTimer );
	this.loadMoreTimer = null;

	const backoff = this.loadMoreBackoff[ getLoadMoreKey.call( this ) ];
	if ( ! backoff || ! this.isShowing || ! this.isVisible ) {
		return;
	}

	const wait_ms = backoff.retryAt - Date.now();
	if ( wait_ms > 0 ) {
		this.loadMoreTimer = setTimeout( () => resumeLoadMoreRetry.call( this ), wait_ms );
		return;
	}
	if ( this.notesRequest || this.gettingFilteredNotes ) {
		this.loadMoreTimer = setTimeout( () => resumeLoadMoreRetry.call( this ), 1000 );
		return;
	}
	this.loadMore();
}

/**
 * Return the tab name load-more pages for: the active filter's name, or `all` when unfiltered.
 */
function getLoadMoreKey() {
	return this.filter ? this.filterName : 'all';
}

function loadMore() {
	if ( Date.now() < ( this.loadMoreBackoff[ getLoadMoreKey.call( this ) ]?.retryAt ?? 0 ) ) {
		return;
	}

	// Filtered tabs paginate their own window, advancing only while the server
	// still has matching notes.
	if ( this.filter ) {
		const key = this.filterName;
		if ( this.gettingFilteredNotes || ! this.hasMoreNotes( key ) ) {
			return;
		}
		// Page older notes additively, anchored on the view's oldest. `before` is
		// epoch seconds, not the ISO timestamp.
		const filteredIds = getFilteredNoteIds( store.getState(), key ) ?? [];
		const oldestId = filteredIds[ filteredIds.length - 1 ];
		const oldest = oldestId && getAllNotes( store.getState() ).find( ( n ) => n.id === oldestId );
		if ( ! oldest ) {
			return;
		}
		this.getFilteredNotes( Math.floor( Date.parse( oldest.timestamp ) / 1000 ) );
		return;
	}

	// Older pages extend the list, so wait until it has loaded: a filtered fetch or
	// a push can put notes in the store before then, but they aren't the list.
	if ( ! this.listLoaded || ! this.hasMoreNotes() ) {
		return;
	}
	if ( this.notesRequest === 'panel-check' ) {
		this.pendingNotesRequest = () => {
			if ( ! this.filter ) {
				this.loadMore();
			}
		};
		return;
	}
	if ( this.notesRequest ) {
		return;
	}

	// Anchor on the view's own window (`noteList`), not the shared store: a
	// filtered fetch seeds the store with older notes, so pacing `before` off it
	// could skip notes this view hasn't loaded. Fall back to the store only first.
	const allNotes = getAllNotes( store.getState() );
	const oldestId = this.noteList.length
		? this.noteList[ this.noteList.length - 1 ].id
		: allNotes[ allNotes.length - 1 ]?.id;
	const oldest = allNotes.find( ( note ) => note.id === oldestId );
	if ( ! oldest ) {
		return;
	}

	// The endpoint's `before` cursor is UNIX epoch seconds, not the note's ISO
	// timestamp; a raw string is ignored and load-more would refetch page one.
	this.getNotes( Math.floor( Date.parse( oldest.timestamp ) / 1000 ) );
}

// Depth telemetry, recorded once an older page has merged: how far down the tab
// the reader got, and whether that exhausted the list.
function trackLoadMore( filter, total, reachedEnd, surface ) {
	recordTracksEvent( 'calypso_notification_load_more', {
		surface,
		filter,
		total,
		reached_end: reachedEnd,
	} );
}

// Whether the server may still have notes older than those already loaded.
// `allNotesLoaded` latches once a short page proves the server is exhausted;
// until then there may be more, capped at max_limit. The note list uses this to
// keep its optimistic `totalItems` ahead of the scroll window so DataViews
// keeps advancing it.
//
// Pass the tab being rendered: the component reads this during render, before its
// effect calls setFilter, so relying on `this.filterName` would return the
// previous tab's answer on the first render after a switch — stalling DataViews'
// infinite scroll for good.
function hasMoreNotes( filterName = this.filterName ) {
	if ( filterName !== 'all' ) {
		const filteredIds = getFilteredNoteIds( store.getState(), filterName ) ?? [];
		return (
			( this.filteredHasMore[ filterName ] ?? false ) &&
			! isLoadMoreStalled.call( this, filterName, filteredIds[ filteredIds.length - 1 ] )
		);
	}
	// Measure this view's own window (`noteList`), not the shared store, which a
	// filtered fetch can inflate to the cap with notes outside this window.
	const viewNotes = this.noteList.length ? this.noteList : getAllNotes( store.getState() );
	return (
		! this.allNotesLoaded &&
		viewNotes.length < settings.max_limit &&
		! isLoadMoreStalled.call( this, 'all', viewNotes[ viewNotes.length - 1 ]?.id )
	);
}

// Whether the tab's older page last came back cut with nothing new, and it still pages from
// the same note. Paging resumes once the tab's oldest note changes.
function isLoadMoreStalled( key, oldestId ) {
	return oldestId !== undefined && this.loadMoreStalledAt[ key ] === oldestId;
}

// A note marked as unread here keeps that status until the server sends the
// note again, which it does not do on its own while the live connection is up.
function refreshLocalUnreads() {
	const { allNotes, noteReads } = getStoredNotes( store.getState() );

	Object.keys( noteReads )
		.filter( ( noteId ) => noteReads[ noteId ] === false && allNotes[ noteId ] )
		.forEach( ( noteId ) => this.getNote( noteId ) );
}

function refreshPanelNotes() {
	if (
		! this.isVisible ||
		! this.isShowing ||
		! this.subscribed ||
		! this.listLoaded ||
		Date.now() < this.nextPanelRefreshAt
	) {
		return;
	}

	if ( this.notesRequest === 'older' ) {
		this.pendingNotesRequest = refreshPanelNotes;
		return;
	}
	this.getNotesList( { fromPanel: true, askedByUser: true } );
}

function setVisibility( { isShowing, isVisible } ) {
	if ( this.isShowing === isShowing && this.isVisible === isVisible ) {
		return;
	}

	const becameVisible = isVisible && ! this.isVisible;
	this.isShowing = isShowing;
	this.isVisible = isVisible;

	debug( 'Visibility set', {
		isShowing: this.isShowing,
		isVisible: this.isVisible,
	} );

	// Fetch notification when visible for the first time or visible and showing
	if ( isVisible && ( ! this.lastSeenTime || isShowing ) ) {
		this.updateLastSeenTime( 0 );
		this.openingPanel = isShowing;
		this.main();
		this.openingPanel = false;
	} else if ( becameVisible && this.mayHaveMissedNotes ) {
		this.main();
	}

	if ( isVisible && this.filteredRefreshPending ) {
		this.filteredRefreshPending = false;
		this.refreshFilteredNotes();
	}

	if ( isVisible && isShowing ) {
		// Opening the panel or returning to the page lets a stalled tab try its older page once more.
		this.loadMoreStalledAt = {};
		// main() sleeps while live updates are connected, so a note whose push never
		// arrived would stay missing until the panel asks for the list.
		refreshPanelNotes.call( this );
		refreshLocalUnreads.call( this );
	}

	resumeLoadMoreRetry.call( this );
}

/**
 * Loads a tab again, after its first load failed, when the person asks to.
 *
 * Sends at most one request: none while one for the tab is already in flight, whose
 * answer then settles the tab. The tab shows its loading state until then.
 * @param {string} [filterName] The tab whose "Try again" was pressed (see getFilters).
 */
function retryLoad( filterName = 'all' ) {
	if ( ! getFilters()[ filterName ]?.query ) {
		this.waitingForRetryLoad = false;
		store.dispatch( actions.ui.loadNotes() );
		this.getNotes();
		return;
	}

	store.dispatch( actions.ui.loadNotes( { filter: filterName } ) );
	// Another surface sharing this client, like the panel opened over the full
	// page, may have made a different tab active since this one failed.
	if ( filterName !== this.filterName ) {
		this.setFilter( filterName );
	}
	this.getFilteredNotes();
}

function setLocale( locale ) {
	this.locale = locale;
}

function getNoteFields() {
	return this.includeNoteContext ? `${ NOTE_FIELDS },note_context` : NOTE_FIELDS;
}

Client.prototype.main = main;
Client.prototype.reschedule = reschedule;
Client.prototype.getNote = getNote;
Client.prototype.getNotes = getNotes;
Client.prototype.getNotesList = getNotesList;
Client.prototype.getFilteredNotes = getFilteredNotes;
Client.prototype.refreshFilteredNotes = refreshFilteredNotes;
Client.prototype.setFilter = setFilter;
Client.prototype.updateLastSeenTime = updateLastSeenTime;
Client.prototype.loadMore = loadMore;
Client.prototype.hasMoreNotes = hasMoreNotes;
Client.prototype.refreshNotes = refreshNotes;
Client.prototype.setVisibility = setVisibility;
Client.prototype.retryLoad = retryLoad;
Client.prototype.setLocale = setLocale;

export default Client;
