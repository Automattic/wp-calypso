import '@testing-library/jest-dom/vitest';
import nodeCrypto from 'node:crypto';
import { TextDecoder, TextEncoder } from 'node:util';
import { Worker } from 'node:worker_threads';
import nock from 'nock';
import ResizeObserver from 'resize-observer-polyfill';
import { afterAll, beforeAll, beforeEach, vi } from 'vitest';

const isJsdom = typeof window !== 'undefined';
const testGlobals = globalThis as unknown as Record< string, unknown >;

// React Testing Library's `waitFor` only advances fake timers when it finds a global `jest`.
testGlobals.jest = {
	advanceTimersByTime: ( ms: number ) => vi.advanceTimersByTime( ms ),
};

if ( isJsdom ) {
	await import( 'vitest-canvas-mock' );
}

testGlobals.google = {};

// @wordpress/components calls `CSS.supports()`, which jsdom lacks. Keep `CSS.escape`, which
// jest-dom's `css.escape` dependency has already polyfilled.
testGlobals.CSS = { ...globalThis.CSS, supports: vi.fn() };

if ( isJsdom ) {
	// jsdom's DOMException comes from another realm, so `instanceof Error` is false under Vitest.
	Object.setPrototypeOf( globalThis.DOMException.prototype, Error.prototype );

	// jsdom 20 has no `PointerEvent`, which Base UI constructs when a checkbox is clicked.
	if ( typeof window.PointerEvent === 'undefined' ) {
		testGlobals.PointerEvent = class PointerEvent extends window.MouseEvent {
			pointerId: number;
			pointerType: string;
			constructor( type: string, init: PointerEventInit = {} ) {
				super( type, init );
				this.pointerId = init.pointerId ?? 0;
				this.pointerType = init.pointerType ?? '';
			}
		};
	}
}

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

// nock matches a request a macrotask after it starts, so one the previous test left in flight
// would otherwise take a mock this test sets up. Captured, so fake timers can't stall it.
const realSetTimeout = globalThis.setTimeout;
beforeEach( () => new Promise( ( resolve ) => realSetTimeout( resolve, 0 ) ) );

// Node's `http` outlives each file's vm context under `vmForks`, so unpatch it when the file ends.
afterAll( async () => {
	// A test that left fake timers on would stop this timeout from firing.
	vi.useRealTimers();
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	nock.abortPendingRequests();
	nock.restore();
	nock.cleanAll();
} );

// For ReactDOMServer.
testGlobals.TextEncoder = TextEncoder;
testGlobals.TextDecoder = TextDecoder;

globalThis.ResizeObserver = ResizeObserver;

// @wordpress/dataviews' infinite-scroll hook needs IntersectionObserver, which jsdom lacks.
testGlobals.IntersectionObserver = class IntersectionObserver {
	root = null;
	rootMargin = '';
	thresholds = [];
	observe() {}
	unobserve() {}
	disconnect() {}
	takeRecords() {
		return [];
	}
};

// It reads `document` when it loads.
vi.mock( 'wpcom-proxy-request', () => ( {
	canAccessWpcomApis: vi.fn(),
	isCookieAuthMissing: vi.fn( () => false ),
	reloadProxy: vi.fn(),
	requestAllBlogsAccess: vi.fn(),
} ) );

vi.mock( 'smooch', () => ( {} ) );

vi.mock( '@automattic/agenttic-client', () => ( {
	getAgentManager: vi.fn( () => ( {
		createAgent: vi.fn(),
		getAgent: vi.fn(),
	} ) ),
	useAgentChat: vi.fn( () => ( {
		messages: [],
		isLoading: false,
		sendMessage: vi.fn(),
		clearMessages: vi.fn(),
	} ) ),
} ) );

vi.mock( '@automattic/agenttic-ui', () => ( {
	ThinkingMessage: vi.fn( () => 'Thinking...' ),
	AgentUI: vi.fn( () => null ),
	createMessageRenderer: vi.fn(),
	EmptyView: vi.fn( () => null ),
} ) );

globalThis.crypto.randomUUID = () => nodeCrypto.randomUUID();

testGlobals.matchMedia = vi.fn( ( query: string ) => ( {
	matches: false,
	media: query,
	onchange: null,
	addListener: vi.fn(),
	removeListener: vi.fn(),
	addEventListener: vi.fn(),
	removeEventListener: vi.fn(),
	dispatchEvent: vi.fn(),
} ) );

// For @wp-playground/client.
testGlobals.Worker = Worker;
if ( ! globalThis.crypto.subtle ) {
	Object.assign( globalThis.crypto, { subtle: nodeCrypto.subtle } );
}
