import { useReducedMotion } from '@wordpress/compose';
import { useEffect, useRef } from 'react';
import { createFoilRenderer } from './foil-shader';

import './foil-edge.scss';

// How far the foil and its glow reach outside the modal, in pixels.
const EDGE = 6;
const GLOW = 60;

// Where the light rests, as a fraction of the modal's size from its center.
const LIGHT_HOME = [ -0.46, -0.42 ] as const;
const LIGHT_DISTANCE = Math.hypot( ...LIGHT_HOME );
const LIGHT_ANGLE = Math.atan2( LIGHT_HOME[ 1 ], LIGHT_HOME[ 0 ] );

// In seconds: the light goes around once, while the edge swells and then thins to a hairline.
const LAP = 1.8;
const SWELL = 0.18;
const FADE_START = 1.45;
const FADE = 0.75;
const END = FADE_START + FADE;

const clamp = ( value: number ) => Math.max( 0, Math.min( 1, value ) );
const easeInOut = ( value: number ) =>
	value < 0.5 ? 2 * value * value : 1 - 2 * ( 1 - value ) * ( 1 - value );

/**
 * A thin holographic edge around the modal it's rendered in. A light travels around it once, then
 * a hairline stays. With reduced motion, the edge is still.
 */
export default function FoilEdge() {
	const edgeRef = useRef< HTMLCanvasElement >( null );
	const glowRef = useRef< HTMLCanvasElement >( null );
	const isReducedMotion = useReducedMotion();

	useEffect( () => {
		const modal = edgeRef.current?.parentElement;
		const foil = createFoilRenderer();
		const edge = edgeRef.current?.getContext( '2d' );
		const glow = glowRef.current?.getContext( '2d' );
		if ( ! modal || ! foil || ! edge || ! glow ) {
			return;
		}

		const pixelRatio = Math.min( window.devicePixelRatio || 1, 2 );
		const radius = parseFloat( getComputedStyle( modal ).borderTopLeftRadius ) || 0;

		// `strength` goes from 0, the hairline, to 1, the full moment.
		const draw = ( x: number, y: number, strength: number ) => {
			const width = modal.offsetWidth + 2 * EDGE;
			const height = modal.offsetHeight + 2 * EDGE;
			const lightX = width / 2 + x * width;
			const lightY = height / 2 + y * height;
			const thickness = 1 + 3 * strength;

			foil.draw( width, height, x * width, y * height, pixelRatio );
			edge.canvas.width = foil.canvas.width;
			edge.canvas.height = foil.canvas.height;
			edge.drawImage( foil.canvas, 0, 0 );
			edge.scale( pixelRatio, pixelRatio );

			// Cut out the modal, then keep a rim around it that fades away from the light.
			edge.globalCompositeOperation = 'destination-out';
			edge.beginPath();
			edge.roundRect( EDGE, EDGE, width - 2 * EDGE, height - 2 * EDGE, radius );
			edge.fill();
			edge.globalCompositeOperation = 'destination-in';
			const reach = edge.createRadialGradient(
				lightX,
				lightY,
				0,
				lightX,
				lightY,
				width * ( 0.5 + 0.25 * strength )
			);
			reach.addColorStop( 0, 'rgb(0 0 0)' );
			reach.addColorStop( 0.35, 'rgb(0 0 0)' );
			reach.addColorStop( 1, `rgb(0 0 0 / ${ 0.38 + 0.22 * strength })` );
			edge.fillStyle = reach;
			edge.beginPath();
			edge.roundRect(
				EDGE - thickness,
				EDGE - thickness,
				width - 2 * ( EDGE - thickness ),
				height - 2 * ( EDGE - thickness ),
				radius + thickness
			);
			edge.fill();

			// The glow is the rim again, drawn wider and blurred in CSS, so half the size is enough.
			glow.canvas.width = ( width + 2 * GLOW ) / 2;
			glow.canvas.height = ( height + 2 * GLOW ) / 2;
			glow.canvas.style.opacity = String( strength );
			if ( strength === 0 ) {
				return;
			}
			glow.scale( 0.5, 0.5 );
			for ( const spread of [ 3, 8 ] ) {
				glow.drawImage(
					edge.canvas,
					GLOW - spread,
					GLOW - spread,
					width + 2 * spread,
					height + 2 * spread
				);
			}
			glow.globalCompositeOperation = 'destination-in';
			const falloff = glow.createRadialGradient(
				lightX + GLOW,
				lightY + GLOW,
				0,
				lightX + GLOW,
				lightY + GLOW,
				width * 0.55
			);
			falloff.addColorStop( 0, 'rgb(0 0 0)' );
			falloff.addColorStop( 1, 'transparent' );
			glow.fillStyle = falloff;
			glow.fillRect( 0, 0, width + 2 * GLOW, height + 2 * GLOW );
		};

		const start = performance.now();
		let frame = 0;
		let isResting = false;

		const rest = () => draw( ...LIGHT_HOME, isReducedMotion ? 0.8 : 0 );
		const step = ( now: number ) => {
			const time = Math.max( 0, now - start ) / 1000;
			if ( isReducedMotion || time >= END ) {
				isResting = true;
				rest();
				return;
			}
			const angle = LIGHT_ANGLE + easeInOut( clamp( time / LAP ) ) * 2 * Math.PI;
			draw(
				Math.cos( angle ) * LIGHT_DISTANCE,
				Math.sin( angle ) * LIGHT_DISTANCE,
				clamp( time / SWELL ) * ( 1 - clamp( ( time - FADE_START ) / FADE ) )
			);
			frame = requestAnimationFrame( step );
		};
		frame = requestAnimationFrame( step );

		const resizeObserver = new ResizeObserver( () => isResting && rest() );
		resizeObserver.observe( modal );

		return () => {
			cancelAnimationFrame( frame );
			resizeObserver.disconnect();
			foil.dispose();
		};
	}, [ isReducedMotion ] );

	return (
		<>
			<canvas ref={ glowRef } className="site-launch-foil-edge is-glow" aria-hidden="true" />
			<canvas ref={ edgeRef } className="site-launch-foil-edge" aria-hidden="true" />
		</>
	);
}
