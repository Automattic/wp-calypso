import { getPrototypeOverrides, isPrototypeControlsEnabled } from '@automattic/api-queries';
import { useEffect, useReducer } from 'react';

export const PROTOTYPE_CONTROLS_EVENT = 'a4a-prototype-controls-change';

/** Development only: the current prototype overrides, re-read whenever the panel changes them. */
export function usePrototypeOverrides() {
	const [ , rerender ] = useReducer( ( n: number ) => n + 1, 0 );
	useEffect( () => {
		if ( ! isPrototypeControlsEnabled() ) {
			return;
		}
		window.addEventListener( PROTOTYPE_CONTROLS_EVENT, rerender );
		return () => window.removeEventListener( PROTOTYPE_CONTROLS_EVENT, rerender );
	}, [] );
	return getPrototypeOverrides();
}
