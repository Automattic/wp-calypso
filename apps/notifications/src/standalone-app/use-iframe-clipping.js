import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { receiveMessage, sendMessage } from '../standalone/messaging';

const PANES = '.wpnc-app__list-pane, .wpnc-app__detail-pane';
const POPOVERS =
	'.components-popover__content, .wpnc__keyboard-shortcuts-popover, [role="tooltip"]';
const PADDING = 8;

export function getPanelInsets() {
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

export default function useIframeClipping( enabled, showing ) {
	const [ isReady, setIsReady ] = useState( false );
	const requestId = useRef( 0 );
	const modalOpen = useRef( false );
	const scheduleInsets = useRef( () => {} );

	const open = useCallback( () => {
		modalOpen.current = true;
		setIsReady( false );
		sendMessage( { action: 'clipModal', open: true, requestId: ++requestId.current } );
	}, [] );
	const close = useCallback( () => {
		modalOpen.current = false;
		setIsReady( false );
		sendMessage( { action: 'clipModal', open: false, requestId: requestId.current } );
		scheduleInsets.current();
	}, [] );

	useEffect( () => {
		if ( ! enabled ) {
			return;
		}
		const onMessage = receiveMessage( ( message ) => {
			if (
				message.action === 'clipModalReady' &&
				message.requestId === requestId.current &&
				modalOpen.current
			) {
				setIsReady( true );
			}
		} );
		window.addEventListener( 'message', onMessage );
		return () => window.removeEventListener( 'message', onMessage );
	}, [ enabled ] );

	useEffect( () => {
		if ( ! enabled || ! showing ) {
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
		scheduleInsets.current = schedule;
		const resize = new ResizeObserver( schedule );
		const observed = new Set();
		const refresh = () => {
			const elements = new Set( document.querySelectorAll( `${ PANES }, ${ POPOVERS }` ) );
			observed.forEach( ( element ) => {
				if ( ! elements.has( element ) ) {
					resize.unobserve( element );
					observed.delete( element );
				}
			} );
			elements.forEach( ( element ) => {
				if ( ! observed.has( element ) ) {
					resize.observe( element );
					observed.add( element );
				}
			} );
			if ( lastInsets ) {
				schedule();
			} else {
				cancelAnimationFrame( frame );
				measure();
			}
		};
		const mutations = new MutationObserver( refresh );
		mutations.observe( document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: [ 'class', 'style', 'hidden' ],
		} );
		const measureViewport = () => {
			cancelAnimationFrame( frame );
			measure();
		};
		window.addEventListener( 'resize', measureViewport );
		document.addEventListener( 'transitionrun', schedule, true );
		document.addEventListener( 'scroll', schedule, true );
		refresh();
		// A fully clipped iframe may have animation frames throttled until its first bounds arrive.
		measureViewport();
		return () => {
			cancelAnimationFrame( frame );
			resize.disconnect();
			mutations.disconnect();
			window.removeEventListener( 'resize', measureViewport );
			document.removeEventListener( 'transitionrun', schedule, true );
			document.removeEventListener( 'scroll', schedule, true );
			scheduleInsets.current = () => {};
		};
	}, [ enabled, showing ] );

	return useMemo(
		() => ( enabled ? { isReady, open, close } : null ),
		[ enabled, isReady, open, close ]
	);
}
