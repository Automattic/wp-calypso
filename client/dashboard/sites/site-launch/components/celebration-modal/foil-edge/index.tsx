import { useReducedMotion } from '@wordpress/compose';
import { useEffect, useRef, useState } from 'react';
import { createFoil, FOIL_OUTSET } from './create-foil';

import './style.scss';

/** How far the glow reaches past the dialog, in pixels. Matches the inset in the stylesheet. */
const GLOW_OUTSET = 60;
const GLOW_SCALE = 0.5;

/**
 * The motion, in seconds. The phases overlap so that one flows into the next.
 *
 * - Anticipation: the light gathers at the top left corner.
 * - Sweep: it crosses to the bottom right corner, revealing the foil as it goes.
 * - Settle: it fades out, from the middle of the sweep on.
 * - Tint: color spreads from the light to the rest of the foil.
 */
const TOTAL_DURATION = 2.5;
const ANTICIPATION = { start: 0, end: 0.51 };
const SWEEP = { start: 0, end: 1.66 };
const SETTLE = { start: 0.85, end: TOTAL_DURATION };
const TINT = { start: 0, end: 0.56 };

/** The easing of each phase, as the values of a CSS `cubic-bezier()`. */
type Easing = [ number, number, number, number ];
const SWEEP_EASING: Easing = [ 0.6, 0, 0.4, 1 ];
const FADE_EASING: Easing = [ 0.45, 0, 0.55, 1 ];
const TINT_EASING: Easing = [ 0.42, 0, 0.58, 1 ];

/** Positions of the light along the diagonal, where the corners are at -1 and 1. */
const SWEEP_FROM = -1;
const SWEEP_TO = 1;

const FULL_TINT = 0.34;

/** The still image for reduced motion. */
const STILL_SWEEP = -0.6;
const STILL_STRENGTH = 0.8;

/** The same curve as `cubic-bezier()` in CSS, for a progress from 0 to 1. */
function ease( [ x1, y1, x2, y2 ]: Easing, progress: number ) {
	const bezier = ( a: number, b: number, t: number ) =>
		3 * ( 1 - t ) ** 2 * t * a + 3 * ( 1 - t ) * t ** 2 * b + t ** 3;
	let low = 0;
	let high = 1;
	for ( let i = 0; i < 20; i++ ) {
		const middle = ( low + high ) / 2;
		if ( bezier( x1, x2, middle ) < progress ) {
			low = middle;
		} else {
			high = middle;
		}
	}
	return bezier( y1, y2, ( low + high ) / 2 );
}

function getPhase( time: number, { start, end }: typeof SWEEP, easing: Easing ) {
	const progress = ( time - start ) / ( end - start );
	if ( progress <= 0 ) {
		return 0;
	}
	return progress >= 1 ? 1 : ease( easing, progress );
}

/**
 * A thin holographic edge for the dialog it's rendered in. Light gathers at a corner and crosses it
 * once, as if the dialog were a foil card that tilts, then it fades out. With reduced motion it's a
 * still image.
 */
export default function FoilEdge() {
	const isReducedMotion = useReducedMotion();
	const [ isOver, setIsOver ] = useState( false );
	const wrapperRef = useRef< HTMLDivElement >( null );
	const foilRef = useRef< HTMLCanvasElement >( null );
	const glowRef = useRef< HTMLCanvasElement >( null );

	useEffect( () => {
		const wrapper = wrapperRef.current;
		const foil = foilRef.current;
		const glow = glowRef.current;
		const drawFoil = foil && createFoil( foil );
		if ( ! wrapper || ! glow || ! drawFoil ) {
			return;
		}

		const radius = parseFloat( getComputedStyle( wrapper ).borderTopLeftRadius ) || 0;
		let sweep = isReducedMotion ? STILL_SWEEP : SWEEP_FROM;
		let strength = isReducedMotion ? STILL_STRENGTH : 0;
		let tint = isReducedMotion ? FULL_TINT : 0;

		const draw = () => {
			const width = wrapper.offsetWidth + 2 * FOIL_OUTSET;
			const height = wrapper.offsetHeight + 2 * FOIL_OUTSET;
			const front = isReducedMotion ? 1 : sweep;
			drawFoil( { width, height, radius, sweep, front, strength, tint } );
			drawGlow( glow, foil, { width, height, sweep, strength } );
		};

		let frame = 0;
		if ( ! isReducedMotion ) {
			let start: number | undefined;
			const step = ( now: number ) => {
				start ??= now;
				const time = ( now - start ) / 1000;
				sweep = SWEEP_FROM + ( SWEEP_TO - SWEEP_FROM ) * getPhase( time, SWEEP, SWEEP_EASING );
				strength =
					getPhase( time, ANTICIPATION, FADE_EASING ) *
					( 1 - getPhase( time, SETTLE, FADE_EASING ) );
				tint = FULL_TINT * getPhase( time, TINT, TINT_EASING );
				draw();
				if ( time < TOTAL_DURATION ) {
					frame = requestAnimationFrame( step );
				} else {
					setIsOver( true );
				}
			};
			frame = requestAnimationFrame( step );
		}

		// Also draws the first frame, since an observer reports the initial size.
		const observer = new ResizeObserver( draw );
		observer.observe( wrapper );

		// Browsers can show a canvas that lost its context as a white box.
		const onContextLost = () => setIsOver( true );
		foil.addEventListener( 'webglcontextlost', onContextLost );

		return () => {
			foil.removeEventListener( 'webglcontextlost', onContextLost );
			cancelAnimationFrame( frame );
			observer.disconnect();
		};
	}, [ isReducedMotion ] );

	if ( isOver ) {
		return null;
	}

	return (
		<div ref={ wrapperRef } className="site-launch-foil-edge" aria-hidden="true">
			<canvas ref={ glowRef } className="site-launch-foil-edge__glow" />
			<canvas ref={ foilRef } className="site-launch-foil-edge__foil" />
		</div>
	);
}

/** The light the foil casts around itself: a copy of it, only near the band, that CSS blurs. */
function drawGlow(
	glow: HTMLCanvasElement,
	foil: HTMLCanvasElement,
	{
		width,
		height,
		sweep,
		strength,
	}: { width: number; height: number; sweep: number; strength: number }
) {
	glow.style.opacity = String( strength );
	const context = strength > 0 ? glow.getContext( '2d' ) : null;
	if ( ! context ) {
		return;
	}

	const offset = GLOW_OUTSET - FOIL_OUTSET;
	const glowWidth = width + 2 * offset;
	const glowHeight = height + 2 * offset;
	glow.width = glowWidth * GLOW_SCALE;
	glow.height = glowHeight * GLOW_SCALE;
	context.scale( GLOW_SCALE, GLOW_SCALE );
	context.drawImage( foil, offset, offset, width, height );

	const x = glowWidth / 2 + ( sweep * width ) / 2;
	const y = glowHeight / 2 + ( sweep * height ) / 2;
	// Across the band, along the diagonal.
	const dx = width * 0.4;
	const dy = height * 0.4;
	const mask = context.createLinearGradient( x - dx, y - dy, x + dx, y + dy );
	mask.addColorStop( 0, 'transparent' );
	mask.addColorStop( 0.5, '#000' );
	mask.addColorStop( 1, 'transparent' );
	context.globalCompositeOperation = 'destination-in';
	context.fillStyle = mask;
	context.fillRect( 0, 0, glowWidth, glowHeight );
}
