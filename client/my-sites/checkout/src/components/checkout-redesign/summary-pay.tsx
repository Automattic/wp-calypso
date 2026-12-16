import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

/**
 * Wide screens, single-page signup: Pay at the end of the summary, with the
 * lines that go under it (`children`). While its place is below the window's
 * edge, Pay waits in a tray at the window's foot, so it's always in view; the
 * tray goes once the page has scrolled that far. Checkout portals the button in
 * (`PayInSummary`).
 */
export function SummaryPay( {
	setSlotEl,
	children,
}: {
	setSlotEl: ( element: HTMLElement | null ) => void;
	children: ReactNode;
} ) {
	const placeRef = useRef< HTMLDivElement >( null );
	const [ isInTray, setIsInTray ] = useState( false );

	// The marker stays at the foot of Pay's own place while Pay is in the tray.
	useEffect( () => {
		const place = placeRef.current;
		if ( ! place || typeof IntersectionObserver === 'undefined' ) {
			return;
		}
		const observer = new IntersectionObserver( ( entries ) => {
			const entry = entries[ entries.length - 1 ];
			setIsInTray( ! entry.isIntersecting && entry.boundingClientRect.top > 0 );
		} );
		observer.observe( place );
		return () => observer.disconnect();
	}, [] );

	// A summary taller than the window scrolls to its end before it stays put
	// (single-page-signup.scss), so the lines under Pay can be reached.
	useEffect( () => {
		const summary = placeRef.current?.closest< HTMLElement >( '.checkout__summary-area' );
		if ( ! summary || typeof ResizeObserver === 'undefined' ) {
			return;
		}
		const observer = new ResizeObserver( () => {
			summary.style.setProperty(
				'--checkout-redesign-summary-height',
				`${ summary.offsetHeight }px`
			);
		} );
		observer.observe( summary );
		return () => observer.disconnect();
	}, [] );

	return (
		<>
			<div
				ref={ setSlotEl }
				className="checkout-redesign-summary-pay"
				data-in-tray={ isInTray || undefined }
			/>
			<div ref={ placeRef } aria-hidden />
			{ children }
		</>
	);
}

/** Puts Pay in the summary while it stays among checkout's steps, whose state it needs. */
export function PayInSummary( {
	slotEl,
	children,
}: {
	slotEl: HTMLElement | null;
	children: ReactNode;
} ) {
	return slotEl && createPortal( children, slotEl );
}
