import { useEffect } from 'react';
import { sendMessage } from '../standalone/messaging';

const PANES = '.wpnc-app__list-pane, .wpnc-app__detail-pane';
const POPOVERS =
	'.components-popover__content, .wpnc__keyboard-shortcuts-popover, [role="tooltip"]';
const PADDING = 8;

export function getPanelInsets() {
	if ( document.querySelector( '.components-modal__screen-overlay' ) ) {
		return { top: 0, right: 0, bottom: 0, left: 0 };
	}
	const app = document.querySelector( '.wpnc-app' );
	if ( ! app ) {
		return null;
	}
	const appRect = app.getBoundingClientRect();
	const rects = [ ...document.querySelectorAll( `${ PANES }, ${ POPOVERS }` ) ]
		.filter( ( element ) => {
			if ( element.matches( '.wpnc-app__detail-pane:not(.is-open)' ) ) {
				return element.getAnimations?.().some( ( animation ) => animation.playState === 'running' );
			}
			return true;
		} )
		.map( ( element ) => {
			const rect = element.getBoundingClientRect();
			const container = element.matches( PANES )
				? appRect
				: { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
			return {
				left: Math.max( rect.left, container.left ),
				top: Math.max( rect.top, container.top ),
				right: Math.min( rect.right, container.right ),
				bottom: Math.min( rect.bottom, container.bottom ),
			};
		} )
		.filter( ( rect ) => rect.right > rect.left && rect.bottom > rect.top );
	if ( ! rects.length ) {
		return null;
	}
	const x = Math.max(
		0,
		Math.floor( Math.min( ...rects.map( ( rect ) => rect.left ) ) - PADDING )
	);
	const y = Math.max( 0, Math.floor( Math.min( ...rects.map( ( rect ) => rect.top ) ) - PADDING ) );
	return {
		top: y,
		left: x,
		right: Math.max(
			0,
			innerWidth - Math.ceil( Math.max( ...rects.map( ( rect ) => rect.right ) ) + PADDING )
		),
		bottom: Math.max(
			0,
			innerHeight - Math.ceil( Math.max( ...rects.map( ( rect ) => rect.bottom ) ) + PADDING )
		),
	};
}

export default function useIframeClipping( showing ) {
	useEffect( () => {
		if ( ! showing ) {
			return;
		}
		let frame = 0;
		let lastInsets = '';
		const measure = () => {
			frame = 0;
			const insets = getPanelInsets();
			const key = JSON.stringify( insets );
			if ( insets && key !== lastInsets ) {
				lastInsets = key;
				sendMessage( { action: 'panelInsets', ...insets } );
			}
			if (
				[ ...document.querySelectorAll( `${ PANES }, ${ POPOVERS }` ) ].some( ( element ) =>
					element.getAnimations?.().some( ( animation ) => animation.playState === 'running' )
				)
			) {
				frame = requestAnimationFrame( measure );
			}
		};
		const schedule = () => {
			if ( ! frame ) {
				frame = requestAnimationFrame( measure );
			}
		};
		const resize = new ResizeObserver( schedule );
		const refresh = () => {
			resize.disconnect();
			document
				.querySelectorAll( `${ PANES }, ${ POPOVERS }` )
				.forEach( ( el ) => resize.observe( el ) );
			cancelAnimationFrame( frame );
			measure();
		};
		const mutations = new MutationObserver( refresh );
		mutations.observe( document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: [ 'class', 'style', 'hidden' ],
		} );
		window.addEventListener( 'resize', schedule );
		document.addEventListener( 'scroll', schedule, true );
		refresh();
		return () => {
			cancelAnimationFrame( frame );
			resize.disconnect();
			mutations.disconnect();
			window.removeEventListener( 'resize', schedule );
			document.removeEventListener( 'scroll', schedule, true );
		};
	}, [ showing ] );
}
