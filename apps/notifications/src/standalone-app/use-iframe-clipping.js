import { useEffect } from 'react';
import { sendMessage } from '../standalone/messaging';

const PANES = '.wpnc-app__list-pane, .wpnc-app__detail-pane';
const POPOVERS =
	'.components-popover__content, .wpnc__keyboard-shortcuts-popover, [role="tooltip"]';
const SURFACES = `${ PANES }, ${ POPOVERS }`;
const PADDING = 8;
const isAnimating = ( element ) =>
	element.getAnimations?.().some( ( animation ) => animation.playState === 'running' );
const toInset = ( distance ) => Math.max( 0, Math.floor( distance ) - PADDING );

export function getPanelInsets() {
	if ( document.querySelector( '.components-modal__screen-overlay' ) ) {
		return { top: 0, right: 0, bottom: 0, left: 0 };
	}
	const app = document.querySelector( '.wpnc-app' );
	if ( ! app ) {
		return null;
	}
	const viewport = { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
	const appRect = app.getBoundingClientRect();
	let top = innerHeight;
	let left = innerWidth;
	let right = 0;
	let bottom = 0;

	for ( const element of document.querySelectorAll( SURFACES ) ) {
		if ( element.matches( '.wpnc-app__detail-pane:not(.is-open)' ) && ! isAnimating( element ) ) {
			continue;
		}
		const rect = element.getBoundingClientRect();
		const container = element.matches( PANES ) ? appRect : viewport;
		const visible = {
			top: Math.max( rect.top, container.top ),
			left: Math.max( rect.left, container.left ),
			right: Math.min( rect.right, container.right ),
			bottom: Math.min( rect.bottom, container.bottom ),
		};
		if ( visible.right <= visible.left || visible.bottom <= visible.top ) {
			continue;
		}
		top = Math.min( top, visible.top );
		left = Math.min( left, visible.left );
		right = Math.max( right, visible.right );
		bottom = Math.max( bottom, visible.bottom );
	}

	return right > left && bottom > top
		? {
				top: toInset( top ),
				left: toInset( left ),
				right: toInset( innerWidth - right ),
				bottom: toInset( innerHeight - bottom ),
			}
		: null;
}

export default function useIframeClipping( showing ) {
	useEffect( () => {
		if ( ! showing ) {
			return;
		}
		let frame = 0;
		let lastInsets = '';
		const measure = () => {
			cancelAnimationFrame( frame );
			const insets = getPanelInsets();
			const key = JSON.stringify( insets );
			if ( insets && key !== lastInsets ) {
				lastInsets = key;
				sendMessage( { action: 'panelInsets', ...insets } );
			}
			if ( [ ...document.querySelectorAll( SURFACES ) ].some( isAnimating ) ) {
				frame = requestAnimationFrame( measure );
			}
		};
		const resize = new ResizeObserver( measure );
		const refresh = () => {
			resize.disconnect();
			document.querySelectorAll( SURFACES ).forEach( ( el ) => resize.observe( el ) );
			// Fully clipped frames may throttle animation frames before content appears.
			measure();
		};
		const mutations = new MutationObserver( refresh );
		mutations.observe( document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: [ 'class', 'style', 'hidden' ],
		} );
		window.addEventListener( 'resize', measure );
		document.addEventListener( 'scroll', measure, true );
		refresh();
		return () => {
			cancelAnimationFrame( frame );
			resize.disconnect();
			mutations.disconnect();
			window.removeEventListener( 'resize', measure );
			document.removeEventListener( 'scroll', measure, true );
		};
	}, [ showing ] );
}
