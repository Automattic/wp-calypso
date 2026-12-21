import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { vi } from 'vitest';

// The module under test loads its dependencies with `require`, which `vi.mock` doesn't intercept.
const req = createRequire( import.meta.url );
const stub = ( id, exports ) => {
	const filename = req.resolve( id );
	req.cache[ filename ] = { id: filename, filename, loaded: true, exports };
};

const sockets = [];
stub(
	'ws',
	class extends EventEmitter {
		constructor() {
			super();
			sockets.push( this );
		}
		terminate() {
			queueMicrotask( () => this.emit( 'close' ) );
		}
	}
);
stub( '../../app/lib/keychain', { read: () => Promise.resolve( 'sec' ) } );
stub( '../../app/lib/logger', () => ( { info() {}, debug() {}, error() {} } ) );
stub( '../../app/lib/notifications/api/notes', {} );

describe( 'WPNotificationsAPI', () => {
	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'reconnects after the server closes the socket, but not after a disconnect', async () => {
		vi.useFakeTimers();
		const api = req( '../../app/lib/notifications/api' );

		await api.connect();
		sockets[ 0 ].emit( 'close' );
		await vi.advanceTimersByTimeAsync( 5000 );
		expect( sockets ).toHaveLength( 2 );

		api.disconnect();
		await vi.advanceTimersByTimeAsync( 5 * 60 * 1000 );
		expect( sockets ).toHaveLength( 2 );
	} );
} );
