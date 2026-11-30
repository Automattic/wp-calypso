/**
 * The art behind the signup form: one A4A pattern filling the panel. The
 * patterns are SVGs drawn by the A4A asset portal's art engine, on the brand
 * blue ground. Each page load picks one, never the same as the last load.
 * Purely decorative, styled in style.scss.
 */
import { useMemo } from 'react';
import brackets from 'calypso/assets/images/a8c-for-agencies/signup-patterns/brackets.svg';
import checker from 'calypso/assets/images/a8c-for-agencies/signup-patterns/checker.svg';
import circle from 'calypso/assets/images/a8c-for-agencies/signup-patterns/circle.svg';
import dominoes from 'calypso/assets/images/a8c-for-agencies/signup-patterns/dominoes.svg';
import halftone from 'calypso/assets/images/a8c-for-agencies/signup-patterns/halftone.svg';
import herringbone from 'calypso/assets/images/a8c-for-agencies/signup-patterns/herringbone.svg';
import mosaic from 'calypso/assets/images/a8c-for-agencies/signup-patterns/mosaic.svg';
import quarters from 'calypso/assets/images/a8c-for-agencies/signup-patterns/quarters.svg';
import rings from 'calypso/assets/images/a8c-for-agencies/signup-patterns/rings.svg';
import signal from 'calypso/assets/images/a8c-for-agencies/signup-patterns/signal.svg';

export const PATTERNS: Record< string, string > = {
	brackets,
	checker,
	circle,
	dominoes,
	halftone,
	herringbone,
	mosaic,
	quarters,
	rings,
	signal,
};

export const LAST_PATTERN_KEY = 'a4a-signup-backdrop-kind';

/**
 * A pattern name, never the same as the last page load's. `?art=<name>` pins
 * one, for screenshots.
 */
export function pickPattern( random: () => number = Math.random ): string {
	const names = Object.keys( PATTERNS );
	const pinned = new URLSearchParams( window.location.search ).get( 'art' );
	if ( pinned && names.includes( pinned ) ) {
		return pinned;
	}

	let last: string | null = null;
	try {
		last = window.localStorage.getItem( LAST_PATTERN_KEY );
	} catch {}
	const choices = names.filter( ( name ) => name !== last );
	const name = choices[ Math.floor( random() * choices.length ) ];
	try {
		window.localStorage.setItem( LAST_PATTERN_KEY, name );
	} catch {}
	return name;
}

export default function SignupBackdrop() {
	const name = useMemo( () => pickPattern(), [] );

	return (
		<div className="a4a-signup-v3-backdrop" aria-hidden="true">
			<img className="a4a-signup-v3-backdrop-art" src={ PATTERNS[ name ] } alt="" />
		</div>
	);
}
