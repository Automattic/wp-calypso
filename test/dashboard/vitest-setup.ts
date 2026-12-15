import '@testing-library/jest-dom/vitest';
import { TextDecoder, TextEncoder } from 'node:util';
import { configure } from '@testing-library/dom';
import nock from 'nock';
import ResizeObserver from 'resize-observer-polyfill';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

configure( { asyncUtilTimeout: 2000 } );

const isJsdom = typeof window !== 'undefined';
const testGlobals = globalThis as unknown as Record< string, unknown >;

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

	// ExPlat waits up to 5 seconds for the cookie that Tracks sets before it requests an experiment.
	// Without it, only a slow test makes that request.
	document.cookie = 'tk_ai=test-anonymous-id';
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

// Node's `http` outlives each file's vm context under `vmForks`, so unpatch it when the file ends.
afterAll( async () => {
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	nock.abortPendingRequests();
	nock.restore();
} );

const unmockedRequests = new Set< string >();
nock.emitter.on( 'no match', ( request: Request ) => {
	unmockedRequests.add( `${ request.method } ${ request.url }` );
} );

const realSetTimeout = globalThis.setTimeout;

afterEach( async () => {
	await new Promise( ( resolve ) => realSetTimeout( resolve, 0 ) );

	nock.cleanAll();
	vi.clearAllMocks();

	// The app handles a failed request, so without this a test can pass with a request it doesn't mock.
	const requests = [ ...unmockedRequests ];
	unmockedRequests.clear();
	if ( requests.length > 0 ) {
		throw new Error(
			`This test made requests that it doesn't mock:\n\n${ requests.join( '\n' ) }\n\n` +
				'Mock them with nock.'
		);
	}
} );

// For ReactDOMServer.
testGlobals.TextEncoder = TextEncoder;
testGlobals.TextDecoder = TextDecoder;

globalThis.ResizeObserver = ResizeObserver;

// jsdom doesn't implement scrollIntoView, which @wordpress/components' ComboboxControl calls when
// navigating its suggestion list with the arrow keys.
if (
	typeof globalThis.Element !== 'undefined' &&
	typeof globalThis.Element.prototype.scrollIntoView !== 'function'
) {
	globalThis.Element.prototype.scrollIntoView = function () {};
}

// jsdom has no layout and doesn't implement checkVisibility. Without it, Ariakit falls back to
// measuring elements, so it treats every element as hidden and never moves focus to it.
if (
	typeof globalThis.Element !== 'undefined' &&
	typeof globalThis.Element.prototype.checkVisibility !== 'function'
) {
	const isDisplayed = ( element: Element | null ): boolean =>
		! element ||
		( window.getComputedStyle( element ).display !== 'none' &&
			isDisplayed( element.parentElement ) );
	globalThis.Element.prototype.checkVisibility = function () {
		return this.isConnected && isDisplayed( this );
	};
}

// jsdom doesn't implement scrollTo: on an element it's missing, and on the window it logs a
// "Not implemented" error. The Dashboard's DataViews wrapper calls one or the other after a page
// change.
if ( typeof globalThis.Element !== 'undefined' ) {
	globalThis.Element.prototype.scrollTo = function () {};
}
if ( isJsdom ) {
	window.scrollTo = function () {};
}

// jsdom logs an error when a link is clicked, because it can't really navigate. Yes, we know, so
// prevent that log. See https://github.com/jsdom/jsdom/issues/2112.
// Listen on the window, after React's handlers, because some of them, such as TanStack Router's,
// ignore a click whose default is already prevented.
if ( isJsdom ) {
	window.addEventListener( 'click', ( event ) => {
		const link = event.target instanceof Element && event.target.closest( 'a[href]' );
		if ( link && ! link.getAttribute( 'href' )?.startsWith( '#' ) ) {
			event.preventDefault();
		}
	} );
}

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
