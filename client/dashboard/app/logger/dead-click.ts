import calypsoConfig from '@automattic/calypso-config';
import { logToLogstash } from 'calypso/lib/logstash';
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
const MAX_COVERING_ELEMENTS = 4;

// A press on one of these is meant for it, even when it sits over a link.
const INTERACTIVE_SELECTOR = [
	'button',
	'input',
	'select',
	'textarea',
	'label',
	'summary',
	'[contenteditable=""]',
	'[contenteditable="true"]',
	'[role="button"]',
	'[role="checkbox"]',
	'[role="menuitem"]',
	'[role="option"]',
	'[role="switch"]',
	'[role="tab"]',
].join( ',' );

/**
 * - `no-navigation`: the link got the click, but no navigation started.
 * - `click-missed-link`: the link was pressed and released, but the click
 *   never landed on it, because the link was replaced in between or a listener
 *   above the document swallowed the click.
 * - `link-covered`: an element over the link got the press, so the link never
 *   saw it.
 */
type DeadClickKind = 'no-navigation' | 'click-missed-link' | 'link-covered';

interface PendingCheck {
	kind: DeadClickKind;
	href: string;
	errors: string[];
	// Called when the check is reported, so it describes the page at that time.
	getProperties: () => Record< string, unknown >;
	timeout?: ReturnType< typeof setTimeout >;
}

interface PendingPress extends PendingCheck {
	kind: 'click-missed-link' | 'link-covered';
	pressedAt: number;
	clickTarget: EventTarget | null;
	isReleasedOnTarget: ( target: EventTarget | null ) => boolean;
}

function isPress( check: PendingCheck | undefined ): check is PendingPress {
	return check?.kind === 'click-missed-link' || check?.kind === 'link-covered';
}

function isPlainPrimaryClick( event: MouseEvent ): boolean {
	return (
		event.button === 0 && ! ( event.metaKey || event.altKey || event.ctrlKey || event.shiftKey )
	);
}

function getAnchor( target: EventTarget | null ): HTMLAnchorElement | null {
	const anchor = target instanceof Element ? target.closest( 'a[href]' ) : null;
	return anchor instanceof HTMLAnchorElement ? anchor : null;
}

/**
 * Returns the path an in-app link is expected to navigate to, or `null` for a
 * link the router leaves to the browser or that goes nowhere.
 */
function getInAppPath( anchor: HTMLAnchorElement | null, router: AnyRouter ): string | null {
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

	return url.pathname;
}

/**
 * Returns the in-app link under the pointer when a non-interactive element
 * painted over it got the press instead, along with the elements over it.
 */
function findCoveredLink(
	event: MouseEvent,
	router: AnyRouter
): { href: string; coveringElements: Element[] } | null {
	const { target } = event;
	if (
		! ( target instanceof Element ) ||
		target.closest( INTERACTIVE_SELECTOR ) ||
		typeof document.elementsFromPoint !== 'function'
	) {
		return null;
	}

	// Topmost first, so whatever comes before the link is painted over it.
	const elements = document.elementsFromPoint( event.clientX, event.clientY );
	const linkIndex = elements.findIndex( ( element ) => {
		const anchor = getAnchor( element );
		return !! anchor && ! anchor.contains( target );
	} );
	// At the top, the link isn't covered: the target isn't under the pointer.
	if ( linkIndex <= 0 ) {
		return null;
	}

	const href = getInAppPath( getAnchor( elements[ linkIndex ] ), router );
	return href ? { href, coveringElements: elements.slice( 0, linkIndex ) } : null;
}

function describeElement( target: EventTarget | null ): string {
	if ( ! ( target instanceof Element ) ) {
		return '';
	}

	const id = target.id ? `#${ target.id }` : '';
	const classes =
		typeof target.className === 'string'
			? target.className.trim().split( /\s+/ ).filter( Boolean ).slice( 0, 3 )
			: [];

	return [ target.tagName.toLowerCase() + id, ...classes ].join( '.' );
}

function describeStyle( element: Element ): Record< string, string > {
	const style = window.getComputedStyle( element );
	return {
		opacity: style.opacity,
		visibility: style.visibility,
		pointer_events: style.pointerEvents,
		position: style.position,
		z_index: style.zIndex,
		background_color: style.backgroundColor,
	};
}

function isDialogOpen(): boolean {
	return Array.from( document.querySelectorAll( '[role="dialog"], [aria-modal="true"]' ) ).some(
		( dialog ) => dialog.getClientRects().length > 0
	);
}

function getErrorMessage( reason: unknown ): string {
	if ( reason instanceof Error ) {
		return `${ reason.name }: ${ reason.message }`;
	}

	return String( reason );
}

/**
 * Reports in-app links that don't start a router navigation when used, which
 * fails silently: the page stays put, and since no route throws, no error page
 * renders and nothing gets logged. Errors raised in the meantime are attached,
 * in case one of them is the cause. See `DeadClickKind` for what's reported.
 */
export function initDeadClickMonitor( router: AnyRouter ): () => void {
	if ( typeof document === 'undefined' ) {
		return () => {};
	}

	// One check at a time: a later press or click replaces it, and a navigation
	// or a page unload clears it.
	let pending: PendingCheck | undefined;
	let reportCount = 0;
	// Safari on iOS reports taps as mouse clicks, so this comes from the press, not the click.
	// https://bugs.webkit.org/show_bug.cgi?id=282988
	let pressedWith: string | undefined;

	const clearPending = () => {
		clearTimeout( pending?.timeout );
		pending = undefined;
	};

	const report = ( check: PendingCheck ) => {
		// The "unsaved changes" confirmation can legitimately cancel the navigation.
		if ( navigationStore.getSnapshot().shouldBlock || reportCount >= MAX_REPORTS_PER_PAGE_LOAD ) {
			return;
		}

		reportCount++;

		// A modal's backdrop covers links on purpose, so those reports are only hints.
		const dialogOpen = isDialogOpen();
		const isProduction = calypsoConfig( 'env_id' ) === 'dashboard-production';

		logToLogstash( {
			feature: 'calypso_client',
			message: 'Dashboard link click did not start a navigation',
			severity: isProduction && ! dialogOpen ? 'error' : 'debug',
			tags: [ 'dashboard', 'dead-click' ],
			properties: {
				kind: check.kind,
				env_id: calypsoConfig( 'env_id' ),
				path: window.location.pathname,
				href: check.href,
				router_status: router.state.status,
				dialog_open: dialogOpen,
				errors: check.errors.join( ' | ' ).slice( 0, MAX_ERRORS_LENGTH ),
				...check.getProperties(),
			},
		} );
	};

	const startTimer = ( check: PendingCheck ) => {
		check.timeout = setTimeout( () => {
			if ( pending === check ) {
				pending = undefined;
				report( check );
			}
		}, DEAD_CLICK_TIMEOUT_MS );
	};

	const handlePointerDown = ( event: PointerEvent ) => {
		if ( ! event.isPrimary || ! isPlainPrimaryClick( event ) ) {
			return;
		}

		pressedWith = event.pointerType;
		clearPending();
		if ( reportCount >= MAX_REPORTS_PER_PAGE_LOAD ) {
			return;
		}

		const anchor = getAnchor( event.target );
		const href = getInAppPath( anchor, router );
		if ( anchor && href ) {
			const press: PendingPress = {
				kind: 'click-missed-link',
				href,
				errors: [],
				pressedAt: event.timeStamp,
				clickTarget: null,
				// It counts as released on the link even if the link was replaced by one for the same page.
				isReleasedOnTarget: ( target ) => {
					const releasedOn = getAnchor( target );
					return releasedOn === anchor || getInAppPath( releasedOn, router ) === href;
				},
				getProperties: () => ( {
					pointer_type: event.pointerType,
					link_connected: anchor.isConnected,
					click_target: describeElement( press.clickTarget ),
				} ),
			};
			pending = press;
			return;
		}

		const coveredLink = anchor ? null : findCoveredLink( event, router );
		if ( coveredLink ) {
			const { coveringElements } = coveredLink;
			const press: PendingPress = {
				kind: 'link-covered',
				href: coveredLink.href,
				errors: [],
				pressedAt: event.timeStamp,
				clickTarget: null,
				isReleasedOnTarget: ( target ) => target === event.target,
				getProperties: () => ( {
					pointer_type: event.pointerType,
					covering_elements: coveringElements
						.slice( 0, MAX_COVERING_ELEMENTS )
						.map( describeElement )
						.join( ' | ' ),
					...describeStyle( coveringElements[ 0 ] ),
				} ),
			};
			pending = press;
		}
	};

	const handlePointerUp = ( event: PointerEvent ) => {
		if ( ! event.isPrimary || ! isPress( pending ) || pending.timeout ) {
			return;
		}

		// A drag off the press target or a long press isn't expected to click.
		if (
			! pending.isReleasedOnTarget( event.target ) ||
			event.timeStamp - pending.pressedAt > LONG_PRESS_MS
		) {
			clearPending();
			return;
		}

		startTimer( pending );
	};

	const handleClick = ( event: MouseEvent ) => {
		const isMouse = pressedWith === 'mouse';
		pressedWith = undefined;
		const anchor = getAnchor( event.target );
		// Only a mouse follows a link that has a menu. Touch, a pen and the keyboard open the menu.
		if ( ! isMouse && anchor?.getAttribute( 'aria-haspopup' ) === 'menu' ) {
			clearPending();
			return;
		}

		const href = isPlainPrimaryClick( event ) ? getInAppPath( anchor, router ) : null;

		if ( ! href ) {
			if ( isPress( pending ) ) {
				pending.clickTarget = event.target;
			}
			return;
		}

		// The click landed on a link, so checking the click takes over from checking the press.
		clearPending();
		if ( reportCount >= MAX_REPORTS_PER_PAGE_LOAD ) {
			return;
		}

		const click: PendingCheck = {
			kind: 'no-navigation',
			href,
			errors: [],
			getProperties: () => ( {
				default_prevented: event.defaultPrevented,
				is_trusted: event.isTrusted,
				target: describeElement( event.target ),
			} ),
		};
		pending = click;
		startTimer( click );
	};

	const handleError = ( event: ErrorEvent ) => {
		pending?.errors.push( getErrorMessage( event.error ?? event.message ) );
	};

	const handleRejection = ( event: PromiseRejectionEvent ) => {
		pending?.errors.push( getErrorMessage( event.reason ) );
	};

	// Capture phase, so presses and clicks are recorded before React's handlers
	// run and whatever they throw lands inside the pending window.
	document.addEventListener( 'pointerdown', handlePointerDown, true );
	document.addEventListener( 'pointerup', handlePointerUp, true );
	document.addEventListener( 'click', handleClick, true );
	window.addEventListener( 'error', handleError );
	window.addEventListener( 'unhandledrejection', handleRejection );
	window.addEventListener( 'pagehide', clearPending );
	const unsubscribe = router.subscribe( 'onBeforeNavigate', clearPending );

	return () => {
		clearPending();
		document.removeEventListener( 'pointerdown', handlePointerDown, true );
		document.removeEventListener( 'pointerup', handlePointerUp, true );
		document.removeEventListener( 'click', handleClick, true );
		window.removeEventListener( 'error', handleError );
		window.removeEventListener( 'unhandledrejection', handleRejection );
		window.removeEventListener( 'pagehide', clearPending );
		unsubscribe();
	};
}
