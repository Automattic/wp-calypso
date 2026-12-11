import clsx from 'clsx';
import { useEffect, useState } from 'react';

const OUT_MS = 80;

/**
 * A value that changes in place Tick: the old one fades out
 * (80ms), then the new one fades in (200ms), instead of snapping.
 */
export function Tick( { value }: { value: string } ) {
	const [ shown, setShown ] = useState( value );
	const [ phase, setPhase ] = useState< 'idle' | 'out' | 'in' >( 'idle' );

	useEffect( () => {
		if ( value === shown ) {
			return;
		}
		setPhase( 'out' );
		const timer = window.setTimeout( () => {
			setShown( value );
			setPhase( 'in' );
		}, OUT_MS );
		return () => window.clearTimeout( timer );
	}, [ value, shown ] );

	return (
		<span
			className={ clsx(
				'checkout-redesign-tick',
				phase === 'out' && 'is-out',
				phase === 'in' && 'is-in'
			) }
		>
			{ shown }
		</span>
	);
}
