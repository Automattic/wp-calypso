import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

const DURATION = 200;
const EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

const prefersReducedMotion = () =>
	typeof window !== 'undefined' &&
	window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches;

/**
 * Clips the box while it grows or folds (see style.scss), and no longer, so
 * a tip inside can reach past it once it has settled.
 */
function markAnimating( element: HTMLElement | null, duration: number ) {
	if ( ! element || prefersReducedMotion() ) {
		return;
	}
	element.dataset.animating = '';
	window.setTimeout( () => delete element.dataset.animating, duration + 50 );
}

/**
 * Something that appears and disappears in the flow Reveal: it
 * grows open and fades in, then folds shut and fades out, instead of popping.
 * While it closes it keeps showing what it last showed. `gap` is the parent's
 * flex gap, pulled back as it closes so the space around it slides too.
 */
export function Reveal( {
	show,
	gap = 0,
	appear = false,
	children,
}: {
	show: boolean;
	gap?: number;
	/** Grow open on first render too: something added after the page loaded. */
	appear?: boolean;
	children: ReactNode;
} ) {
	const ref = useRef< HTMLDivElement >( null );
	const last = useRef< ReactNode >( children );
	const [ isMounted, setIsMounted ] = useState( show );
	// Open on the first render (the page loading) shows it as it is; opening
	// later grows it open with CSS, which can grow to whatever height the
	// content settles at (the card form loads in after it appears).
	const [ shouldAnimateOpen, setShouldAnimateOpen ] = useState( appear && show );
	if ( show ) {
		last.current = children;
	}
	if ( show && ! isMounted ) {
		setIsMounted( true );
		setShouldAnimateOpen( true );
	}

	const isFirstRender = useRef( true );
	const closing = useRef< Animation | null >( null );
	useLayoutEffect( () => {
		const element = ref.current;
		if ( isFirstRender.current ) {
			isFirstRender.current = false;
			if ( element?.hasAttribute( 'data-animate-open' ) ) {
				markAnimating( element, DURATION );
			}
			return;
		}
		if ( show ) {
			markAnimating( element, DURATION );
			// Reopened while folding shut: grow back from where it is, over the
			// time the fold had taken, instead of jumping to full height.
			const fold = closing.current;
			if ( fold && element ) {
				const style = window.getComputedStyle( element );
				const height = element.getBoundingClientRect().height;
				const opacity = Number( style.opacity );
				const marginTop = style.marginTop;
				const fullHeight = element.scrollHeight;
				fold.cancel();
				closing.current = null;
				element.animate(
					[
						{ height: `${ height }px`, opacity, marginTop },
						{ height: `${ fullHeight }px`, opacity: 1, marginTop: '0px' },
					],
					{ duration: Math.max( DURATION * ( 1 - opacity ), 60 ), easing: EASING }
				);
			}
			return;
		}
		if ( ! element || prefersReducedMotion() || typeof element.animate !== 'function' ) {
			setIsMounted( false );
			return;
		}
		// Closing: fold from its height now to nothing, then leave the page.
		element.dataset.animating = '';
		const animation = element.animate(
			[
				{ height: `${ element.offsetHeight }px`, opacity: 1, marginTop: '0px' },
				{ height: '0px', opacity: 0, marginTop: `${ -gap }px` },
			],
			// Held shut until it leaves the page, so it doesn't spring back for a frame.
			{ duration: DURATION, easing: EASING, fill: 'forwards' }
		);
		closing.current = animation;
		animation.onfinish = () => {
			closing.current = null;
			setIsMounted( false );
		};
	}, [ show, gap ] );
	useLayoutEffect( () => () => closing.current?.cancel(), [] );

	if ( ! isMounted ) {
		return null;
	}
	return (
		<div
			ref={ ref }
			className="checkout-redesign-reveal-box"
			data-animate-open={ shouldAnimateOpen || undefined }
			style={ { '--checkout-redesign-reveal-gap': `${ -gap }px` } as CSSProperties }
		>
			{ last.current }
		</div>
	);
}
