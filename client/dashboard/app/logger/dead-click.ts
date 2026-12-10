import calypsoConfig from '@automattic/calypso-config';
import { logToLogstash } from 'calypso/lib/logstash';
import { isDashboardBackport } from '../../utils/is-dashboard-backport';
import { navigationStore } from '../navigation-blocker/navigation-blocker-store';
import type { AnyRouter } from '@tanstack/react-router';

/**
 * How long a click on an in-app link may take to start a router navigation
 * before it counts as a dead click. The router starts navigating within a few
 * microtasks of the click, so this leaves a wide margin.
 */
export const DEAD_CLICK_TIMEOUT_MS = 1000;

/**
 * Presses held longer than this are long presses (a context menu on touch
 * screens), which aren't expected to click.
 */
export const LONG_PRESS_MS = 800;

const MAX_REPORTS_PER_PAGE_LOAD = 3;
const MAX_ERRORS_LENGTH = 500;

interface InAppLink {
	anchor: HTMLAnchorElement;
	url: URL;
}

interface PendingClick {
	event: MouseEvent;
	href: string;
	errors: string[];
	timeout: ReturnType< typeof setTimeout >;
}

interface PendingPress {
	anchor: HTMLAnchorElement;
	href: string;
	pointerType: string;
	pressedAt: number;
	clickTarget: EventTarget | null;
	errors: string[];
	timeout?: ReturnType< typeof setTimeout >;
}

function getAnchor( target: EventTarget | null ): HTMLAnchorElement | null {
	const anchor = target instanceof Element ? target.closest( 'a[href]' ) : null;
	return anchor instanceof HTMLAnchorElement ? anchor : null;
}

/**
 * Returns the in-app link a press or click is expected to navigate to, or
 * `null` for ones the router leaves to the browser or that go nowhere.
 */
function getInAppLink( event: MouseEvent, router: AnyRouter ): InAppLink | null {
	if ( event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey ) {
		return null;
	}

	const anchor = getAnchor( event.target );
	if ( ! anchor ) {
		return null;
	}

	if ( ( anchor.target && anchor.target !== '_self' ) || anchor.hasAttribute( 'download' ) ) {
		return null;
	}

	const url = new URL( anchor.href, window.location.href );
	if ( url.origin !== window.location.origin ) {
		return null;
	}

	const basepath = router.basepath.replace( /\/$/, '' );
	if ( basepath && url.pathname !== basepath && ! url.pathname.startsWith( `${ basepath }/` ) ) {
		return null;
	}

	if ( url.pathname === window.location.pathname && url.search === window.location.search ) {
		return null;
	}

	return { anchor, url };
}

function describeElement( target: EventTarget | null ): string {
	if ( ! ( target instanceof Element ) ) {
		return '';
	}

	const tagName = target.tagName.toLowerCase();
	const classes =
		typeof target.className === 'string'
			? target.className.trim().split( /\s+/ ).filter( Boolean ).slice( 0, 3 )
			: [];

	return [ tagName, ...classes ].join( '.' );
}

function getErrorMessage( reason: unknown ): string {
	if ( reason instanceof Error ) {
		return `${ reason.name }: ${ reason.message }`;
	}

	return String( reason );
}

/**
 * Reports in-app links that don't start a router navigation when used, in two ways:
 *
 * - `no-navigation`: the link got the click, but no navigation started.
 * - `click-missed-link`: the link was pressed and released, but the click never
 *   landed on it, because the link was replaced or covered in between, or a
 *   listener above the document swallowed the click.
 *
 * Either fails silently: the page stays put, and since no route throws, no
 * error page renders and nothing gets logged. Errors raised in the meantime are
 * attached, in case one of them is the cause.
 */
export function initDeadClickMonitor( router: AnyRouter ): () => void {
	if ( typeof document === 'undefined' || isDashboardBackport() ) {
		return () => {};
	}

	let pendingClick: PendingClick | undefined;
	let pendingPress: PendingPress | undefined;
	let reportCount = 0;

	const clearPendingClick = () => {
		if ( pendingClick ) {
			clearTimeout( pendingClick.timeout );
			pendingClick = undefined;
		}
	};

	const clearPendingPress = () => {
		if ( pendingPress ) {
			clearTimeout( pendingPress.timeout );
			pendingPress = undefined;
		}
	};

	const clearAll = () => {
		clearPendingClick();
		clearPendingPress();
	};

	const report = (
		kind: 'no-navigation' | 'click-missed-link',
		href: string,
		errors: string[],
		properties: Record< string, unknown >
	) => {
		// The "unsaved changes" confirmation can legitimately cancel the navigation.
		if ( navigationStore.getSnapshot().shouldBlock || reportCount >= MAX_REPORTS_PER_PAGE_LOAD ) {
			return;
		}

		reportCount++;

		logToLogstash( {
			feature: 'calypso_client',
			message: 'Dashboard link click did not start a navigation',
			severity: calypsoConfig( 'env_id' ) === 'dashboard-production' ? 'error' : 'debug',
			tags: [ 'dashboard', 'dead-click' ],
			properties: {
				kind,
				env_id: calypsoConfig( 'env_id' ),
				path: window.location.pathname,
				href,
				router_status: router.state.status,
				visibility_state: document.visibilityState,
				errors: errors.join( ' | ' ).slice( 0, MAX_ERRORS_LENGTH ),
				...properties,
			},
		} );
	};

	const handlePointerDown = ( event: PointerEvent ) => {
		if ( ! event.isPrimary || reportCount >= MAX_REPORTS_PER_PAGE_LOAD ) {
			return;
		}

		const link = getInAppLink( event, router );
		if ( ! link ) {
			return;
		}

		clearPendingPress();
		pendingPress = {
			anchor: link.anchor,
			href: link.url.pathname,
			pointerType: event.pointerType,
			pressedAt: event.timeStamp,
			clickTarget: null,
			errors: [],
		};
	};

	const handlePointerUp = ( event: PointerEvent ) => {
		const press = pendingPress;
		if ( ! press || ! event.isPrimary || press.timeout ) {
			return;
		}

		// A drag off the link or a long press isn't expected to click. The link
		// counts as released on even if it was replaced by one for the same page.
		const releasedOn = getAnchor( event.target );
		const isReleasedOnLink =
			releasedOn === press.anchor ||
			( !! releasedOn && new URL( releasedOn.href, window.location.href ).pathname === press.href );
		if ( ! isReleasedOnLink || event.timeStamp - press.pressedAt > LONG_PRESS_MS ) {
			clearPendingPress();
			return;
		}

		press.timeout = setTimeout( () => {
			if ( pendingPress !== press ) {
				return;
			}

			pendingPress = undefined;
			report( 'click-missed-link', press.href, press.errors, {
				pointer_type: press.pointerType,
				link_connected: press.anchor.isConnected,
				click_target: describeElement( press.clickTarget ),
			} );
		}, DEAD_CLICK_TIMEOUT_MS );
	};

	const handleClick = ( event: MouseEvent ) => {
		const link = getInAppLink( event, router );
		if ( ! link ) {
			if ( pendingPress ) {
				pendingPress.clickTarget = event.target;
			}
			return;
		}

		// The click landed on a link, so the click check takes over from the press check.
		clearAll();

		const click: PendingClick = {
			event,
			href: link.url.pathname,
			errors: [],
			timeout: setTimeout( () => {
				if ( pendingClick !== click ) {
					return;
				}

				pendingClick = undefined;
				report( 'no-navigation', click.href, click.errors, {
					default_prevented: click.event.defaultPrevented,
					is_trusted: click.event.isTrusted,
					target: describeElement( click.event.target ),
				} );
			}, DEAD_CLICK_TIMEOUT_MS ),
		};
		pendingClick = click;
	};

	const recordError = ( message: string ) => {
		pendingClick?.errors.push( message );
		pendingPress?.errors.push( message );
	};

	const handleError = ( event: ErrorEvent ) => {
		recordError( getErrorMessage( event.error ?? event.message ) );
	};

	const handleRejection = ( event: PromiseRejectionEvent ) => {
		recordError( getErrorMessage( event.reason ) );
	};

	// Capture phase, so presses and clicks are recorded before React's handlers
	// run and whatever they throw lands inside the pending window.
	document.addEventListener( 'pointerdown', handlePointerDown, true );
	document.addEventListener( 'pointerup', handlePointerUp, true );
	document.addEventListener( 'click', handleClick, true );
	window.addEventListener( 'error', handleError );
	window.addEventListener( 'unhandledrejection', handleRejection );
	window.addEventListener( 'pagehide', clearAll );
	const unsubscribe = router.subscribe( 'onBeforeNavigate', clearAll );

	return () => {
		clearAll();
		document.removeEventListener( 'pointerdown', handlePointerDown, true );
		document.removeEventListener( 'pointerup', handlePointerUp, true );
		document.removeEventListener( 'click', handleClick, true );
		window.removeEventListener( 'error', handleError );
		window.removeEventListener( 'unhandledrejection', handleRejection );
		window.removeEventListener( 'pagehide', clearAll );
		unsubscribe();
	};
}
