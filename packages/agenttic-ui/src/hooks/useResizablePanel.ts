import {
	animate,
	type AnimationPlaybackControls,
	type MotionValue,
	useMotionValue,
} from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { morphSpring } from '../components/animations';
import { DEFAULT_BOUNDARY_INSETS, STYLE_CONSTANTS } from '../utils/constants';
import type { BoundaryInsets, ChatSize } from '../types';

interface SizeBounds {
	minWidth: number;
	minHeight: number;
	maxWidth?: number;
	maxHeight?: number;
}

// The inset viewport the panel is clamped to (constraint box).
function getViewportBox( insets: BoundaryInsets ): {
	width: number;
	height: number;
} {
	return {
		width: window.innerWidth - insets.left - insets.right,
		height: window.innerHeight - insets.top - insets.bottom,
	};
}

// Clamp a candidate size into [min, ceiling]. Min wins over max so a viewport
// smaller than the floor never inverts the bounds.
function clampSizeToBox(
	candidate: ChatSize,
	bounds: SizeBounds,
	insets: BoundaryInsets
): ChatSize {
	const box = getViewportBox( insets );
	const maxW = Math.min( bounds.maxWidth ?? box.width, box.width );
	const maxH = Math.min( bounds.maxHeight ?? box.height, box.height );
	return {
		width: Math.max( bounds.minWidth, Math.min( candidate.width, maxW ) ),
		height: Math.max( bounds.minHeight, Math.min( candidate.height, maxH ) ),
	};
}

// The rendered footprint for a given chat state. Single source of truth shared by
// the mount seed and the size-morph effect so the first paint matches the state
function footprintForState(
	state: string,
	expandedSize: ChatSize,
	compactHeight: number,
	resizable: boolean
): ChatSize {
	if ( state === 'collapsed' ) {
		return {
			width: STYLE_CONSTANTS.COLLAPSED_SIZE,
			height: STYLE_CONSTANTS.COLLAPSED_SIZE,
		};
	}
	if ( state === 'minimized' ) {
		return {
			width: STYLE_CONSTANTS.COMPACT_WIDTH,
			height: STYLE_CONSTANTS.COLLAPSED_SIZE,
		};
	}
	if ( state === 'compact' ) {
		return { width: STYLE_CONSTANTS.COMPACT_WIDTH, height: compactHeight };
	}
	// Expanded: honor the resized size only when resize is enabled.
	return {
		width: expandedSize.width,
		height: resizable ? expandedSize.height : STYLE_CONSTANTS.EXPANDED_HEIGHT,
	};
}

export interface UseResizablePanelArgs {
	resizable?: boolean | 'horizontal' | 'vertical';
	defaultSize?: ChatSize;
	size?: ChatSize;
	minSize?: Partial< ChatSize >;
	maxSize?: Partial< ChatSize >;
	chatState: string;
	compactHeight: number;
	// x/y are owned by the drag hook; the resize loop shifts them to keep the
	// opposite edge pinned. The composition hook passes them into both hooks.
	x: MotionValue< number >;
	y: MotionValue< number >;
	// Drag-hook position reconcile, run after a programmatic size change so the
	// panel re-clamps/re-snaps. The caller passes the frame-width delta (NEW −
	// OLD) so a right-side panel keeps its pinned edge. Bridged in by the
	// composition hook.
	repositionForResize: ( deltaWidth: number ) => void;
	onResize?: ( size: ChatSize ) => void;
	onResizeEnd?: ( size: ChatSize ) => void;
	// Per-side viewport insets (resolved boundaryInset).
	insets?: BoundaryInsets;
}

export interface UseResizablePanelResult {
	width: MotionValue< number >;
	height: MotionValue< number >;
	isResizing: boolean;
	expandedSizeRef: React.MutableRefObject< ChatSize >;
	getPanelSize: () => ChatSize;
	clampSize: ( size: ChatSize ) => ChatSize;
	// Clamps the committed expanded size back into the current viewport, writing
	// the corrected size to the motion values + ref. The drag hook's window-resize
	// handler calls this before re-clamping position.
	clampToViewport: () => void;
	// Commits the built-in default size (`layoutCommand.resetSize`); returns it,
	// or null when resizing is off or a gesture is active.
	resetToDefaultSize: () => ChatSize | null;
	getHeightForState: ( state: string ) => number;
	handleResizePointerDown: ( event: React.PointerEvent< HTMLDivElement > ) => void;
}

// Owns the resize concern: the live width/height motion values, gesture state,
// clamp/geometry helpers, the pointer loop, and the collapse/expand size morph.
// Composes with the drag hook via the shared x/y motion values passed in.
export function useResizablePanel( {
	resizable = false,
	defaultSize,
	size,
	minSize,
	maxSize,
	chatState,
	compactHeight,
	x,
	y,
	repositionForResize,
	onResize,
	onResizeEnd,
	insets = DEFAULT_BOUNDARY_INSETS,
}: UseResizablePanelArgs ): UseResizablePanelResult {
	// Resize size floor, defaulting to today's size so an unsupplied min can never
	// shrink the panel below its historical footprint.
	const minWidth = minSize?.width ?? STYLE_CONSTANTS.COMPACT_WIDTH;
	const minHeight = minSize?.height ?? STYLE_CONSTANTS.EXPANDED_HEIGHT;

	// Compute the mount seed once (useMotionValue only reads its first argument):
	// clamp the default expanded size into the viewport (parity with the controlled
	// `size` path) and seed the live motion values from the MOUNT-STATE footprint,
	// not the expanded size — seeding the expanded size flashed a full-size panel
	// for one frame before the morph shrank it to the launcher.
	const [ seed ] = useState( () => {
		const expanded = clampSizeToBox(
			{
				width: defaultSize?.width ?? STYLE_CONSTANTS.COMPACT_WIDTH,
				height: defaultSize?.height ?? STYLE_CONSTANTS.EXPANDED_HEIGHT,
			},
			{
				minWidth,
				minHeight,
				maxWidth: maxSize?.width,
				maxHeight: maxSize?.height,
			},
			insets
		);
		return {
			expanded,
			footprint: footprintForState( chatState, expanded, compactHeight, Boolean( resizable ) ),
		};
	} );

	// Live width/height, seeded at the mount-state footprint.
	const width = useMotionValue( seed.footprint.width );
	const height = useMotionValue( seed.footprint.height );

	// Last committed expanded size. Survives collapse/minimize (which morph the
	// motion values to a fixed footprint) so re-expanding restores the resized size.
	const expandedSizeRef = useRef< ChatSize >( seed.expanded );

	const resizingRef = useRef< {
		edge: string;
		startX: number;
		startY: number;
		startWidth: number;
		startHeight: number;
		startPosX: number;
		startPosY: number;
	} | null >( null );

	// The size springs in flight. Stopped through these controls rather than
	// width/height.stop(): motion clears a value's tracked animation when an
	// earlier one settles, so a spring started while the mount morph is still
	// pending is no longer reachable from the motion value.
	const sizeAnimationsRef = useRef< AnimationPlaybackControls[] >( [] );
	const animateSize = useCallback(
		( target: ChatSize ) => {
			sizeAnimationsRef.current.forEach( ( controls ) => controls.stop() );
			sizeAnimationsRef.current = [
				animate( width, target.width, morphSpring ),
				animate( height, target.height, morphSpring ),
			];
			return sizeAnimationsRef.current;
		},
		[ width, height ]
	);

	// Mid-gesture flag: the inner content `layout` stays off until pointer-up
	// (layout fights the manual width/height writes).
	const [ isResizing, setIsResizing ] = useState( false );

	// Clamp a candidate size into [min, ceiling] against the current viewport.
	const clampSize = useCallback(
		( candidate: ChatSize ): ChatSize =>
			clampSizeToBox(
				candidate,
				{
					minWidth,
					minHeight,
					maxWidth: maxSize?.width,
					maxHeight: maxSize?.height,
				},
				insets
			),
		[ maxSize?.width, maxSize?.height, minWidth, minHeight, insets ]
	);

	const getHeightForState = useCallback(
		( state: string ) => {
			if ( state === 'collapsed' || state === 'minimized' ) {
				return STYLE_CONSTANTS.COLLAPSED_SIZE;
			}
			if ( state === 'compact' ) {
				return compactHeight;
			}
			// Expanded: honor the last resized height only when resize is enabled.
			return resizable ? expandedSizeRef.current.height : STYLE_CONSTANTS.EXPANDED_HEIGHT;
		},
		[ compactHeight, resizable ]
	);

	// Live panel footprint. Width is the frame the x-math positions (the resized
	// width only while expanded; other states keep the fixed COMPACT_WIDTH frame
	// and the content div compensates inside it). Height is the REAL per-state
	// height — feeding the expanded height to the position clamps while collapsed
	// pushed the small launcher off-screen on short windows.
	const getPanelSize = useCallback(
		(): ChatSize => ( {
			width:
				resizable && chatState === 'expanded'
					? expandedSizeRef.current.width
					: STYLE_CONSTANTS.COMPACT_WIDTH,
			height: getHeightForState( chatState ),
		} ),
		[ resizable, chatState, getHeightForState ]
	);

	// Re-clamp the committed expanded size into the current viewport (window
	// resize). Only expanded owns a resized size; other states are fixed footprint.
	const clampToViewport = useCallback( (): void => {
		if ( resizable && chatState === 'expanded' ) {
			const clamped = clampSize( expandedSizeRef.current );
			width.set( clamped.width );
			height.set( clamped.height );
			expandedSizeRef.current = clamped;
		}
	}, [ resizable, chatState, clampSize, width, height ] );

	// Commit the built-in default size (for `layoutCommand.resetSize`), animating
	// when expanded — other states keep their fixed footprint and pick the new
	// size up on the next expand. Returns the committed size, or null when
	// resizing is off or a gesture owns the motion values.
	const resetToDefaultSize = useCallback( (): ChatSize | null => {
		if ( ! resizable || resizingRef.current ) {
			return null;
		}

		const target = clampSize( {
			width: STYLE_CONSTANTS.COMPACT_WIDTH,
			height: STYLE_CONSTANTS.EXPANDED_HEIGHT,
		} );
		expandedSizeRef.current = target;

		if ( chatState === 'expanded' ) {
			animateSize( target );
		}

		return target;
	}, [ resizable, clampSize, chatState, animateSize ] );

	// The pointer loop attaches its listeners once per gesture, so anything they
	// close over is frozen at pointerdown. Read the render-dependent pieces
	// (consumer callbacks, clamp bounds) through refs so a mid-gesture re-render —
	// e.g. a controlled parent updating onResize/maxSize per move — is honored.
	const onResizeRef = useRef( onResize );
	const onResizeEndRef = useRef( onResizeEnd );
	const clampSizeRef = useRef( clampSize );
	useLayoutEffect( () => {
		onResizeRef.current = onResize;
		onResizeEndRef.current = onResizeEnd;
		clampSizeRef.current = clampSize;
	} );

	// Resize runs its own pointer loop (not a Framer drag): compute the delta from
	// the grab point per active edge, clamp, and write straight to the motion values.
	const handleResizePointerMove = useCallback(
		( event: PointerEvent ) => {
			const resize = resizingRef.current;
			if ( ! resize ) {
				return;
			}

			const dx = event.clientX - resize.startX;
			const dy = event.clientY - resize.startY;
			const { edge } = resize;

			let nextWidth = resize.startWidth;
			let nextHeight = resize.startHeight;

			if ( edge.includes( 'right' ) ) {
				nextWidth = resize.startWidth + dx;
			} else if ( edge.includes( 'left' ) ) {
				nextWidth = resize.startWidth - dx;
			}

			if ( edge.includes( 'bottom' ) ) {
				nextHeight = resize.startHeight + dy;
			} else if ( edge.includes( 'top' ) ) {
				nextHeight = resize.startHeight - dy;
			}

			// Stop the growing edge at the inset instead of letting the panel keep
			// growing from the opposite side once it reaches the bound. Each edge can
			// expand only into the space between the pinned opposite edge and the near
			// inset it grows toward; the bottom-anchored box measures the vertical room
			// from the current dock offset (startPosY ≤ 0).
			const box = getViewportBox( insets );
			if ( edge.includes( 'right' ) ) {
				nextWidth = Math.min( nextWidth, box.width - resize.startPosX );
			} else if ( edge.includes( 'left' ) ) {
				nextWidth = Math.min( nextWidth, resize.startPosX + resize.startWidth );
			}
			if ( edge.includes( 'bottom' ) ) {
				nextHeight = Math.min( nextHeight, resize.startHeight - resize.startPosY );
			} else if ( edge.includes( 'top' ) ) {
				nextHeight = Math.min( nextHeight, box.height + resize.startPosY );
			}

			const clamped = clampSizeRef.current( {
				width: nextWidth,
				height: nextHeight,
			} );

			// Box is bottom-anchored (CSS `bottom`): a left-edge drag shifts x to pin
			// the right edge, a bottom-edge drag shifts y to pin the top edge. The caps
			// above keep these in bounds; the floors are a defensive guard for the
			// min-wins case (viewport smaller than the size floor).
			if ( edge.includes( 'left' ) ) {
				x.set( Math.max( 0, resize.startPosX + ( resize.startWidth - clamped.width ) ) );
			}
			if ( edge.includes( 'bottom' ) ) {
				const minY = Math.min( 0, clamped.height - box.height );
				y.set( Math.max( minY, resize.startPosY + ( clamped.height - resize.startHeight ) ) );
			}

			width.set( clamped.width );
			height.set( clamped.height );
			expandedSizeRef.current = clamped;
			onResizeRef.current?.( clamped );
		},
		[ x, y, width, height, insets ]
	);

	const handleResizePointerUp = useCallback(
		( event: PointerEvent ) => {
			if ( ! resizingRef.current ) {
				return;
			}
			// Null the gesture first: releasePointerCapture can synchronously fire
			// `lostpointercapture` (bound to this same handler), and the guard above
			// must reject that re-entry so onResizeEnd fires exactly once.
			resizingRef.current = null;

			const handleEl = event.currentTarget as HTMLElement | null;
			handleEl?.releasePointerCapture?.( event.pointerId );
			handleEl?.removeEventListener( 'pointermove', handleResizePointerMove );
			handleEl?.removeEventListener( 'pointerup', handleResizePointerUp );
			handleEl?.removeEventListener( 'lostpointercapture', handleResizePointerUp );
			setIsResizing( false );
			onResizeEndRef.current?.( {
				width: width.get(),
				height: height.get(),
			} );
		},
		[ handleResizePointerMove, width, height ]
	);

	const handleResizePointerDown = useCallback(
		( event: React.PointerEvent< HTMLDivElement > ) => {
			const handleEl = event.currentTarget;
			const edge = handleEl.dataset.resizeEdge;
			if ( ! edge ) {
				return;
			}
			event.preventDefault();
			handleEl.setPointerCapture( event.pointerId );

			// A size-morph spring still in flight would keep writing its target over
			// the gesture's width/height on every frame. Commit where it stopped, so a
			// press-and-release without a move doesn't leave the ref at the old target.
			sizeAnimationsRef.current.forEach( ( controls ) => controls.stop() );
			const startSize = { width: width.get(), height: height.get() };
			expandedSizeRef.current = startSize;

			resizingRef.current = {
				edge,
				startX: event.clientX,
				startY: event.clientY,
				startWidth: startSize.width,
				startHeight: startSize.height,
				startPosX: x.get(),
				startPosY: y.get(),
			};
			setIsResizing( true );

			handleEl.addEventListener( 'pointermove', handleResizePointerMove );
			handleEl.addEventListener( 'pointerup', handleResizePointerUp );
			handleEl.addEventListener( 'lostpointercapture', handleResizePointerUp );
		},
		[ x, y, width, height, handleResizePointerMove, handleResizePointerUp ]
	);

	// Size morph. When resize is on, the content div reads width/height from the
	// motion values via style, so drive collapse/expand transitions imperatively.
	const prevChatStateRef = useRef( chatState );
	useEffect( () => {
		const prevChatState = prevChatStateRef.current;
		prevChatStateRef.current = chatState;

		if ( ! resizable ) {
			return;
		}

		const target = footprintForState( chatState, expandedSizeRef.current, compactHeight, true );

		const [ wControls, hControls ] = animateSize( target );

		// The x-frame is COMPACT_WIDTH outside expanded and the resized width
		// inside it, so crossing that boundary changes the footprint x was docked
		// for — re-dock (corner-snap) or edge-pin (free-drag) with the frame delta.
		// Without this, collapsing a right-docked panel resized to 700 strands the
		// bubble (700 − 372)px away from its corner.
		const wasExpanded = prevChatState === 'expanded';
		const isExpanded = chatState === 'expanded';
		if ( wasExpanded !== isExpanded ) {
			const resizedWidth = expandedSizeRef.current.width;
			repositionForResize(
				isExpanded
					? resizedWidth - STYLE_CONSTANTS.COMPACT_WIDTH
					: STYLE_CONSTANTS.COMPACT_WIDTH - resizedWidth
			);
		}

		return () => {
			wControls.stop();
			hControls.stop();
		};
		// repositionForResize is a stable bridge (ref proxy from the composition
		// hook); listing it would re-run the morph on every parent render.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ chatState, resizable, width, height, compactHeight ] );

	// Controlled-size reconciliation. Only runs when a consumer passes `size`;
	// undefined leaves the uncontrolled defaultSize path untouched. Reconciles the
	// clamped target into the live motion values (animating when expanded) and keeps
	// expandedSizeRef in sync so a later expand restores the controlled size.
	useEffect( () => {
		if ( ! resizable || ! size ) {
			return;
		}

		// Mid-gesture the pointer loop owns the motion values and the ref; the
		// per-move onResize→parent→size echo would otherwise re-run the clamp and
		// compare on every pointermove just to bail at the rounding guard.
		if ( resizingRef.current ) {
			return;
		}

		const target = clampSize( size );

		// Feedback guard: bail on the onResizeEnd→parent→size echo. Compare the
		// COMMITTED size — the motion values lag mid-animation (e.g. a command's
		// size reset) and would misread the echo as a new size.
		if (
			Math.round( expandedSizeRef.current.width ) === Math.round( target.width ) &&
			Math.round( expandedSizeRef.current.height ) === Math.round( target.height )
		) {
			expandedSizeRef.current = target;
			return;
		}

		expandedSizeRef.current = target;

		if ( chatState !== 'expanded' ) {
			return;
		}

		// Frame-width delta = committed NEW width − live OLD width, read before
		// the springs start driving width away from the old value.
		const deltaWidth = target.width - width.get();

		const [ wControls, hControls ] = animateSize( target );

		// Reposition AFTER the ref commit (so getPanelSize reads the new size),
		// started alongside the size springs so the pinned edge stays fixed as the
		// panel grows in one motion.
		repositionForResize( deltaWidth );

		return () => {
			wControls.stop();
			hControls.stop();
		};
		// size is the trigger; clampSize/chatState/width/height/repositionForResize
		// are intentionally omitted so a re-animate fires only on a new size value.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ resizable, size?.width, size?.height ] );

	return {
		width,
		height,
		isResizing,
		expandedSizeRef,
		getPanelSize,
		clampSize,
		clampToViewport,
		resetToDefaultSize,
		getHeightForState,
		handleResizePointerDown,
	};
}
