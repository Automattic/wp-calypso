import { useId } from 'react';
import type { ReactNode } from 'react';

/**
 * A small (i) beside a line, with a dark tip above it on hover or focus,
 *: for why something is free, or what a saving is made of.
 */
export function InfoTip( { label, children }: { label: string; children: ReactNode } ) {
	const id = useId();
	return (
		<span className="checkout-redesign-info-tip">
			<button type="button" aria-label={ label } aria-describedby={ id }>
				<svg width={ 14 } height={ 14 } viewBox="0 0 16 16" aria-hidden fill="none">
					<circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.25" />
					<path d="M8 7.25v4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
					<circle cx="8" cy="5" r="0.85" fill="currentColor" />
				</svg>
			</button>
			<span id={ id } role="tooltip">
				{ children }
			</span>
		</span>
	);
}
