import { useSyncExternalStore } from 'react';

/**
 * Local state for the frustration-led prototype, kept in `localStorage` so it survives a reload.
 * `opened` is what the person has run into on locked tools, which is what the promo and the bell
 * name back to them. Nothing is sent to a server.
 */

export type PrototypeMode = 'before' | 'after';

interface State {
	mode: PrototypeMode;
	opened: string[];
	bellRead: boolean;
	/** The site the tools were opened on, so the bell can link back to it. */
	slug: string;
	/** Whether that site is on the Free plan, so the bell pitches the same plan the page does. */
	isFree: boolean;
}

const STORAGE_KEY = 'msd_frustration_led_prototype_v1';
const INITIAL: State = { mode: 'after', opened: [], bellRead: false, slug: '', isFree: true };

function read(): State {
	try {
		const raw = window.localStorage.getItem( STORAGE_KEY );
		return raw ? { ...INITIAL, ...( JSON.parse( raw ) as Partial< State > ) } : INITIAL;
	} catch {
		return INITIAL;
	}
}

let state = read();
const listeners = new Set< () => void >();

function set( next: State ) {
	state = next;
	try {
		window.localStorage.setItem( STORAGE_KEY, JSON.stringify( state ) );
	} catch {
		// Storage can be unavailable; the prototype still works for this page load.
	}
	listeners.forEach( ( listener ) => listener() );
}

export const frustrationActions = {
	setMode: ( mode: PrototypeMode ) => set( { ...state, mode } ),
	openTool: ( id: string, slug: string, isFree: boolean ) =>
		state.opened.includes( id )
			? undefined
			: set( { ...state, opened: [ ...state.opened, id ], bellRead: false, slug, isFree } ),
	markBellRead: () => set( { ...state, bellRead: true } ),
	reset: () => set( { ...INITIAL, mode: state.mode } ),
};

export function useFrustrationPrototype(): State {
	return useSyncExternalStore(
		( listener ) => {
			listeners.add( listener );
			return () => {
				listeners.delete( listener );
			};
		},
		() => state
	);
}

/** True when the prototype is on and showing the new design. */
export function useIsFrustrationLed() {
	return useFrustrationPrototype().mode === 'after';
}

/** The current state, for event handlers that run outside React. */
export function frustrationState() {
	return state;
}
