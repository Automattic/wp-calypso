/**
 * A request a test leaves in flight must be refused by nock, not passed through to the
 * network when the test setup's interceptor preset disposes the interceptors in `afterAll`. A leaked
 * socket outlives the file and can fail whichever suite the worker runs next, e.g. with
 * `read EINVAL`.
 */
const dns = require( 'node:dns' );
const https = require( 'node:https' );

// Long enough for a passed-through request to start its connection.
const DISPATCH_WAIT_MS = 100;

const originalLookup = dns.lookup;
const lookedUpHosts = [];
let requestError;

// nock intercepts at `net.Socket.prototype.connect`, so a stub above that hides requests from it.
// Only a connection that reaches the network resolves its host, so record lookups instead.
beforeAll( () => {
	dns.lookup = ( hostname, options, callback ) => {
		lookedUpHosts.push( hostname );
		( callback ?? options )( new Error( `Real network connection to ${ hostname }` ) );
	};
} );

// Runs after the interceptors are disposed: the preset registers its `afterAll` first.
afterAll( async () => {
	await new Promise( ( resolve ) => setTimeout( resolve, DISPATCH_WAIT_MS ) );
	dns.lookup = originalLookup;

	// eslint-disable-next-line vitest/no-standalone-expect -- the outcome is only visible after teardown.
	expect( lookedUpHosts ).toEqual( [] );
	// eslint-disable-next-line vitest/no-standalone-expect
	expect( requestError?.name ).toBe( 'NetConnectNotAllowedError' );
} );

// eslint-disable-next-line vitest/expect-expect -- asserted in `afterAll`.
test( 'leaves a request in flight', () => {
	https.get( 'https://public-api.wordpress.com/rest/v1.1/me' ).on( 'error', ( error ) => {
		requestError = error;
	} );
} );
