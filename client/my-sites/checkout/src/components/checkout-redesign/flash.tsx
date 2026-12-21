import { useState } from 'react';
import type { ReactNode } from 'react';

/**
 * A value that changes somewhere you may not be looking (a total, a column
 * away from the term you just picked) gets a brief highlighter mark, so the
 * change is seen. Nothing on first load. `strong` is for what's due today.
 */
export function Flash( {
	value,
	strong = false,
	children,
}: {
	value: string | number;
	strong?: boolean;
	children: ReactNode;
} ) {
	const [ seen, setSeen ] = useState( { value, count: 0 } );
	if ( seen.value !== value ) {
		setSeen( { value, count: seen.count + 1 } );
	}
	let flash: string | undefined;
	if ( seen.count ) {
		flash = strong ? 'strong' : '';
	}
	return (
		<span key={ seen.count } className="checkout-redesign-flash" data-flash={ flash }>
			{ children }
		</span>
	);
}

/**
 * Pay's amount changes with the term too, and it's where people look last
 * before paying. Text on the blue can't take a tint, so a ring swells and
 * fades around the button instead. Nothing on first load.
 *
 * Pay shows "Please wait…" while the cart updates, so the amount it last
 * showed is kept by the button's content, which stays mounted, via this hook.
 */
export function usePayFlash( value: number ) {
	const [ seen, setSeen ] = useState( { value, count: 0 } );
	if ( seen.value !== value ) {
		setSeen( { value, count: seen.count + 1 } );
	}
	return seen.count ? (
		<span key={ seen.count } className="checkout-redesign-pay-flash" aria-hidden />
	) : null;
}
