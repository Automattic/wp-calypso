const EventEmitter = require( 'events' ).EventEmitter;
const WebSocket = require( 'ws' );
const keychain = require( '../../../lib/keychain' );
const log = require( '../../../lib/logger' )( 'desktop:notifications:api' );
const { fetchNote, markReadStatus } = require( './notes' );

/*
 * Module constants
 */
const pingMs = 30000; // Pinghub ping measured at ~27s during testing
const minRetryMs = 5000;
const maxRetryMs = 5 * 60 * 1000;

class WPNotificationsAPI extends EventEmitter {
	constructor() {
		super();
		this.retryMs = minRetryMs;
	}

	heartbeat() {
		clearTimeout( this.pingTimeout );

		this.pingTimeout = setTimeout( () => {
			log.info( 'Websocket heartbeat timed out, attempting to reconnect...' );
			this.reconnect();
			// heartbeat timeout: server ping interval + conservative assumption of latency.
		}, pingMs + 1000 );
	}

	async connect( cookie ) {
		this.disconnect();

		// If a cookie value was not explicitly passed in, let's try to fetch it from the keychain
		if ( ! cookie ) {
			cookie = await keychain.read( 'wp_api_sec' );
		}

		if ( ! cookie ) {
			log.info( 'Failed to initialize websocket: missing wp_api_sec cookie' );
			this.ws = null;
			return;
		}

		const ws = new WebSocket(
			'https://public-api.wordpress.com/pinghub/wpcom/me/newest-note-data',
			[],
			{
				headers: {
					Origin: `https://public-api.wordpress.com`,
					Cookie: `wp_api_sec=${ cookie }`,
				},
			}
		);
		this.ws = ws;

		ws.on( 'open', () => {
			log.info( 'Websocket connected' );
			this.heartbeat();
		} );

		ws.on( 'ping', () => {
			log.debug( 'Websocket ping' );
			// A ping, unlike `open`, shows the server kept the connection.
			this.retryMs = minRetryMs;
			this.heartbeat();
		} );

		ws.on( 'close', () => {
			log.info( 'Websocket disconnected' );
			clearTimeout( this.pingTimeout );
			// The server closes the socket from time to time. A socket the app closed itself is no longer current.
			if ( this.ws === ws ) {
				log.info( `Reconnecting websocket in ${ this.retryMs }ms` );
				this.retryTimeout = setTimeout( () => this.reconnect(), this.retryMs );
				this.retryMs = Math.min( this.retryMs * 2, maxRetryMs );
			}
		} );

		ws.on( 'error', ( error ) => {
			log.info( 'Websocket error: ', error );
		} );

		ws.on( 'message', async ( message ) => {
			const json = JSON.parse( message );
			log.debug( 'Received message: ', json );

			const { note_id: noteId } = json;
			if ( ! noteId ) {
				return;
			}

			try {
				const note = await fetchNote( noteId );
				log.debug( 'Parsed note: ', note );
				this.emit( 'note', note );
			} catch ( e ) {
				log.error( `Failed to fetch note with id: ${ noteId }: `, e );
			}
		} );
	}

	reconnect() {
		this.connect().catch( ( e ) => log.error( 'Failed to reconnect websocket: ', e ) );
	}

	async markNoteAsRead( noteId, callback ) {
		try {
			await markReadStatus( noteId, true );
			if ( callback ) {
				callback();
			}
		} catch ( e ) {
			log.error( 'Failed to mark note as read:', e );
		}
	}

	disconnect() {
		clearTimeout( this.retryTimeout );
		if ( this.ws ) {
			this.ws.terminate();
			this.ws = null;
		}
	}
}

module.exports = new WPNotificationsAPI();
