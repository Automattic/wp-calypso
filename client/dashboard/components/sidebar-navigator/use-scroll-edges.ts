import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

// Rounding can leave a pixel or so at either end on high-density screens.
const TOLERANCE = 1;

/**
 * Reports whether a scroll container has more content above or below what's
 * visible. Rechecks on scroll, when the container resizes (window height), and
 * when its content resizes (sections expanding, screens swapping).
 */
export function useScrollEdges(
	scrollRef: RefObject< HTMLElement | null >,
	contentRef: RefObject< HTMLElement | null >
) {
	const [ edges, setEdges ] = useState( { canScrollUp: false, canScrollDown: false } );

	useEffect( () => {
		const scroller = scrollRef.current;
		if ( ! scroller ) {
			return;
		}

		let frame = 0;
		const update = () => {
			frame = 0;
			const { scrollTop, scrollHeight, clientHeight } = scroller;
			const canScrollUp = scrollTop > TOLERANCE;
			const canScrollDown = scrollTop + clientHeight < scrollHeight - TOLERANCE;
			setEdges( ( prev ) =>
				prev.canScrollUp === canScrollUp && prev.canScrollDown === canScrollDown
					? prev
					: { canScrollUp, canScrollDown }
			);
		};
		const schedule = () => {
			if ( ! frame ) {
				frame = window.requestAnimationFrame( update );
			}
		};

		const resizeObserver = new ResizeObserver( schedule );
		resizeObserver.observe( scroller );
		if ( contentRef.current ) {
			resizeObserver.observe( contentRef.current );
		}
		scroller.addEventListener( 'scroll', schedule, { passive: true } );
		update();

		return () => {
			window.cancelAnimationFrame( frame );
			resizeObserver.disconnect();
			scroller.removeEventListener( 'scroll', schedule );
		};
	}, [ scrollRef, contentRef ] );

	return edges;
}
