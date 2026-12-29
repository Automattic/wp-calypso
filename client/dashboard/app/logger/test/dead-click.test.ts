/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import { logToLogstash } from 'calypso/lib/logstash';
import { navigationStore } from '../../navigation-blocker/navigation-blocker-store';
import { DEAD_CLICK_TIMEOUT_MS, LONG_PRESS_MS, initDeadClickMonitor } from '../dead-click';
import type { AnyRouter } from '@tanstack/react-router';

vi.mock( '@automattic/calypso-config', () => ( {
	default: vi.fn( () => 'dashboard-production' ),
} ) );
vi.mock( 'calypso/lib/logstash', () => ( {
	logToLogstash: vi.fn(),
} ) );

const mockedLogToLogstash = vi.mocked( logToLogstash );

function createRouter() {
	const listeners = new Set< () => void >();
	const router = {
		basepath: '/',
		state: { status: 'idle' },
		subscribe: vi.fn( ( event: string, listener: () => void ) => {
			if ( event === 'onBeforeNavigate' ) {
				listeners.add( listener );
			}
			return () => listeners.delete( listener );
		} ),
	};

	return {
		router: router as unknown as AnyRouter,
		startNavigation: () => listeners.forEach( ( listener ) => listener() ),
	};
}

function renderLink( attributes: Record< string, string > = {} ) {
	const link = document.createElement( 'a' );
	link.href = '/domains';
	link.className = 'dashboard-sidebar__menu-item';
	for ( const [ name, value ] of Object.entries( attributes ) ) {
		link.setAttribute( name, value );
	}
	const label = document.createElement( 'span' );
	label.textContent = 'Domains';
	link.appendChild( label );
	document.body.appendChild( link );
	return { link, label };
}

/**
 * Clicks the way TanStack Router's links do when they work: the router's
 * handler cancels the browser navigation and starts its own.
 */
function click( element: Element, init: MouseEventInit = {}, onClick?: ( e: Event ) => void ) {
	const event = new MouseEvent( 'click', { bubbles: true, cancelable: true, button: 0, ...init } );
	const handler = ( e: Event ) => {
		e.preventDefault();
		onClick?.( e );
	};
	element.closest( 'a' )?.addEventListener( 'click', handler );
	element.dispatchEvent( event );
	element.closest( 'a' )?.removeEventListener( 'click', handler );
	return event;
}

function pointer(
	type: 'pointerdown' | 'pointerup',
	element: Element,
	timeStamp: number,
	pointerType = 'mouse'
) {
	const event = new MouseEvent( type, { bubbles: true, cancelable: true, button: 0 } );
	Object.defineProperties( event, {
		isPrimary: { value: true },
		pointerType: { value: pointerType },
		timeStamp: { value: timeStamp },
	} );
	element.dispatchEvent( event );
}

let cleanup: () => void;

beforeEach( () => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	navigationStore.clear();
	window.history.replaceState( null, '', '/sites' );
} );

afterEach( () => {
	cleanup?.();
	document.body.innerHTML = '';
	Reflect.deleteProperty( document, 'elementsFromPoint' );
	vi.useRealTimers();
} );

describe( 'initDeadClickMonitor', () => {
	test( 'reports a click on an in-app link that never starts a navigation', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { label } = renderLink();

		click( label );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( 1 );
		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				feature: 'calypso_client',
				severity: 'error',
				tags: [ 'dashboard', 'dead-click' ],
				properties: expect.objectContaining( {
					kind: 'no-navigation',
					path: '/sites',
					href: '/domains',
					default_prevented: true,
					target: 'span',
					router_status: 'idle',
					errors: '',
				} ),
			} )
		);
	} );

	test( 'attaches the errors raised while the click was pending', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		click( link );
		window.dispatchEvent(
			new ErrorEvent( 'error', { error: new TypeError( 'Cannot read properties of undefined' ) } )
		);
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				properties: expect.objectContaining( {
					target: 'a.dashboard-sidebar__menu-item',
					errors: 'TypeError: Cannot read properties of undefined',
				} ),
			} )
		);
	} );

	test( 'does not report a click that starts a navigation', () => {
		const { router, startNavigation } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		click( link, {}, startNavigation );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'does not report a click that leaves the page', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		click( link );
		window.dispatchEvent( new Event( 'pagehide' ) );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'a modified click', {}, { metaKey: true } ],
		[ 'a middle click', {}, { button: 1 } ],
		[ 'a link that opens a new tab', { target: '_blank' }, {} ],
		[ 'a download link', { download: '' }, {} ],
		[ 'an external link', { href: 'https://external.invalid/domains' }, {} ],
		[ 'a link to the current page', { href: '/sites' }, {} ],
		[ 'a key press that opens a link’s menu', { 'aria-haspopup': 'menu' }, {} ],
	] )( 'ignores %s', ( _name, attributes, init ) => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink( attributes );

		click( link, init );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'does not report a navigation cancelled at the unsaved changes prompt', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();
		navigationStore.set( 'form' );

		click( link );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'reports at most three dead clicks per page load', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		for ( let i = 0; i < 5; i++ ) {
			click( link );
			vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );
		}

		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( 3 );
	} );
} );

describe( 'initDeadClickMonitor, for presses whose click goes astray', () => {
	test( 'reports a link replaced between press and release, whose click lands on the parent', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const nav = document.createElement( 'nav' );
		document.body.appendChild( nav );
		const { link } = renderLink();
		nav.appendChild( link );

		pointer( 'pointerdown', link, 0 );
		const { link: replacement } = renderLink();
		nav.replaceChild( replacement, link );
		pointer( 'pointerup', replacement, 100 );
		nav.dispatchEvent( new MouseEvent( 'click', { bubbles: true, cancelable: true, button: 0 } ) );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( 1 );
		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				properties: expect.objectContaining( {
					kind: 'click-missed-link',
					href: '/domains',
					pointer_type: 'mouse',
					link_connected: false,
					click_target: 'nav',
				} ),
			} )
		);
	} );

	test( 'reports a press whose click never arrives', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		pointer( 'pointerdown', link, 0 );
		pointer( 'pointerup', link, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				properties: expect.objectContaining( {
					kind: 'click-missed-link',
					link_connected: true,
					click_target: '',
				} ),
			} )
		);
	} );

	test( 'does not report a press whose click navigates', () => {
		const { router, startNavigation } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		pointer( 'pointerdown', link, 0 );
		pointer( 'pointerup', link, 100 );
		click( link, {}, startNavigation );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'reports a click that lands on the link but does not navigate only once', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		pointer( 'pointerdown', link, 0 );
		pointer( 'pointerup', link, 100 );
		click( link );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( 1 );
		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				properties: expect.objectContaining( { kind: 'no-navigation' } ),
			} )
		);
	} );

	test.each( [
		[ 'touch', 0 ],
		[ 'mouse', 1 ],
	] )( 'on a link with a menu, reports a %s click %i times', ( pointerType, reports ) => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink( { 'aria-haspopup': 'menu' } );

		pointer( 'pointerdown', link, 0, pointerType );
		pointer( 'pointerup', link, 100, pointerType );
		click( link );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( reports );
	} );

	test( 'ignores a press dragged off the link', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		pointer( 'pointerdown', link, 0 );
		pointer( 'pointerup', document.body, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'ignores a long press', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const { link } = renderLink();

		pointer( 'pointerdown', link, 0 );
		pointer( 'pointerup', link, LONG_PRESS_MS + 1 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );
} );

describe( 'initDeadClickMonitor, for links covered by another element', () => {
	/**
	 * Renders an element over a sidebar link. jsdom doesn't paint, so
	 * `elementsFromPoint` returns what a browser would: the cover, then the link.
	 */
	function renderCoveredLink( cover: HTMLElement = document.createElement( 'div' ) ) {
		const { link, label } = renderLink();
		cover.className = 'stuck-overlay';
		cover.style.position = 'fixed';
		cover.style.opacity = '0';
		document.body.appendChild( cover );
		document.elementsFromPoint = vi.fn( () => [ cover, label, link, document.body ] );
		return cover;
	}

	test( 'reports a press that an element over the link took, when no navigation follows', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink();

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', cover, 100 );
		cover.dispatchEvent(
			new MouseEvent( 'click', { bubbles: true, cancelable: true, button: 0 } )
		);
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( 1 );
		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				severity: 'error',
				properties: expect.objectContaining( {
					kind: 'link-covered',
					path: '/sites',
					href: '/domains',
					pointer_type: 'mouse',
					covering_elements: 'div.stuck-overlay',
					opacity: '0',
					position: 'fixed',
					dialog_open: false,
				} ),
			} )
		);
	} );

	test( 'does not report a covered press followed by a navigation', () => {
		const { router, startNavigation } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink();

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', cover, 100 );
		startNavigation();
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'ignores a press on an interactive element over the link', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink( document.createElement( 'button' ) );

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', cover, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'ignores a press whose target is not under the pointer, with the link on top', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink();
		const link = document.querySelector( 'a' )!;
		document.elementsFromPoint = vi.fn( () => [ link, document.body ] );

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', cover, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'ignores a press with no link under it', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink();
		document.elementsFromPoint = vi.fn( () => [ cover, document.body ] );

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', cover, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'ignores a covered press released elsewhere', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink();

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', document.body, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'logs a covered press as a hint while a dialog is open', () => {
		const { router } = createRouter();
		cleanup = initDeadClickMonitor( router );
		const cover = renderCoveredLink();
		const dialog = document.createElement( 'div' );
		dialog.setAttribute( 'role', 'dialog' );
		dialog.getClientRects = () => [ { width: 100, height: 100 } ] as unknown as DOMRectList;
		document.body.appendChild( dialog );

		pointer( 'pointerdown', cover, 0 );
		pointer( 'pointerup', cover, 100 );
		vi.advanceTimersByTime( DEAD_CLICK_TIMEOUT_MS );

		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				severity: 'debug',
				properties: expect.objectContaining( { kind: 'link-covered', dialog_open: true } ),
			} )
		);
	} );
} );
