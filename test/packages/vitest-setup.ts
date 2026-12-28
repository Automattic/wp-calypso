import '../../build-tools/vite/test-setup/setup-globals';
import nock from 'nock';
import { afterAll, beforeAll, vi } from 'vitest';

// jsdom's `crypto` lacks `randomUUID`, which Node's `crypto` provided outside the vm pools.
if ( globalThis.crypto && typeof globalThis.crypto.randomUUID !== 'function' ) {
	const { webcrypto } = await import( 'node:crypto' );
	Object.defineProperty( globalThis.crypto, 'randomUUID', {
		value: () => webcrypto.randomUUID(),
		configurable: true,
		writable: true,
	} );
}

// user-event's mouse moves report no movement, and Ariakit opens a tooltip on hover only when the mouse moves.
if ( typeof MouseEvent !== 'undefined' ) {
	Object.defineProperty( MouseEvent.prototype, 'movementX', {
		configurable: true,
		get( this: MouseEvent ) {
			return this.type === 'mousemove' ? 1 : 0;
		},
	} );
}

// Ariakit watches the focused element with IntersectionObserver, which jsdom lacks.
( globalThis as unknown as Record< string, unknown > ).IntersectionObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
	takeRecords() {
		return [];
	}
};

// nock patches `http` and `fetch` on import. Vitest runs no `beforeAll` or `afterAll` in a file
// whose tests are all skipped, so activate nock in `beforeAll`, or that file's nock stays in `http`.
// By then the test file has loaded, and if it mocked `fetch` itself, it keeps its mock.
nock.restore();
const unpatchedFetch = globalThis.fetch;
beforeAll( () => {
	const fetch = globalThis.fetch;
	nock.activate();
	if ( fetch !== unpatchedFetch ) {
		globalThis.fetch = fetch;
	}
} );
// Fail any network requests which aren't mocked.
nock.disableNetConnect();

// Node's `http` outlives each file's vm context under `vmForks`, so unpatch it when the file ends.
// Some files leave fake timers on, which would stop the wait below from ever ending.
afterAll( async () => {
	vi.useRealTimers();
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	nock.abortPendingRequests();
	nock.restore();
} );
