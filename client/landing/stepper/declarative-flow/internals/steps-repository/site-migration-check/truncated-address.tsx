import { VisuallyHidden } from '@wordpress/components';
import { useLayoutEffect, useRef, useState } from 'react';

const TAIL_LENGTH = 10;
const ELLIPSIS = '…';
// Punctuation against the ellipsis reads badly, e.g. "example.…" looks like four dots.
const LEADING_PUNCTUATION = /^[.\-_/:]+/;
const TRAILING_PUNCTUATION = /[.\-_/:]+$/;

/**
 * The longest `start…end` form of the address that fits, cutting its middle so the start
 * and the ending (usually the domain) both show.
 */
export const truncateMiddle = ( address: string, fits: ( text: string ) => boolean ) => {
	if ( fits( address ) ) {
		return address;
	}
	const head = address.slice( 0, -TAIL_LENGTH );
	if ( ! head ) {
		return address;
	}
	const end = address.slice( -TAIL_LENGTH ).replace( LEADING_PUNCTUATION, '' );
	const withStart = ( length: number ) =>
		head.slice( 0, length ).replace( TRAILING_PUNCTUATION, '' ) + ELLIPSIS + end;

	let low = 0;
	let high = head.length - 1;
	while ( low < high ) {
		const length = Math.ceil( ( low + high ) / 2 );
		if ( fits( withStart( length ) ) ) {
			low = length;
		} else {
			high = length - 1;
		}
	}
	return withStart( low );
};

/**
 * An address on one line, cut in the middle only when it doesn't fit. The whole address shows
 * on hover and to screen readers.
 */
export const TruncatedAddress = ( { address }: { address: string } ) => {
	const ref = useRef< HTMLSpanElement >( null );
	const [ shown, setShown ] = useState( address );

	useLayoutEffect( () => {
		const element = ref.current;
		if ( ! element ) {
			return;
		}
		let context: CanvasRenderingContext2D | null = null;
		let isActive = true;
		const update = () => {
			if ( ! isActive ) {
				return;
			}
			const width = element.clientWidth;
			// Not laid out (or no canvas, as in tests): show it whole.
			context ??= width ? document.createElement( 'canvas' ).getContext( '2d' ) : null;
			if ( ! width || ! context ) {
				return setShown( address );
			}
			const style = getComputedStyle( element );
			context.font = `${ style.fontStyle } ${ style.fontWeight } ${ style.fontSize } ${ style.fontFamily }`;
			const measure = context;
			setShown( truncateMiddle( address, ( text ) => measure.measureText( text ).width <= width ) );
		};

		update();
		// The web font can land after the first measure, changing every width.
		document.fonts?.ready.then( update );
		const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver( update );
		observer?.observe( element );
		return () => {
			isActive = false;
			observer?.disconnect();
		};
	}, [ address ] );

	const isTruncated = shown !== address;
	return (
		<span
			ref={ ref }
			className="site-migration-confirm__truncated"
			title={ isTruncated ? address : undefined }
		>
			{ isTruncated ? (
				<>
					<span aria-hidden="true">{ shown }</span>
					<VisuallyHidden as="span">{ address }</VisuallyHidden>
				</>
			) : (
				address
			) }
		</span>
	);
};
