import { useEffect, useSyncExternalStore } from 'react';
import type { OmnibarNode } from '@automattic/omnibar';

const NO_NODES: OmnibarNode[] = [];

let currentNodes = NO_NODES;
const listeners = new Set< () => void >();

function setNodes( nodes: OmnibarNode[] ) {
	currentNodes = nodes;
	listeners.forEach( ( listener ) => listener() );
}

function subscribe( listener: () => void ) {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
}

/**
 * The nodes the current page adds to the Omnibar.
 */
export function useOmnibarExtraNodes(): OmnibarNode[] {
	return useSyncExternalStore(
		subscribe,
		() => currentNodes,
		() => NO_NODES
	);
}

/**
 * Add nodes to the Omnibar while the calling component is mounted. Don't call it
 * from a component inside the Omnibar: a new `nodes` array re-renders the Omnibar.
 */
export function useSetOmnibarExtraNodes( nodes: OmnibarNode[] ) {
	useEffect( () => {
		setNodes( nodes );
	}, [ nodes ] );

	useEffect( () => () => setNodes( NO_NODES ), [] );
}
