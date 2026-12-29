import { useDispatch, useSelect } from '@wordpress/data';
import { AGENTS_MANAGER_STORE } from '../stores';
import type { AgentsManagerSelect } from '@automattic/data-stores';

/**
 * The teaser's open state, kept in the Agents Manager store so the entry buttons and the
 * panel read it as they do for the chat; the store never saves it on a teaser host (`stores.ts`).
 */
export function useTeaserOpenState() {
	const { setIsOpen, setIsMinimized } = useDispatch( AGENTS_MANAGER_STORE );
	const { isOpen, isMinimized, isChatVisible } = useSelect( ( select ) => {
		const store: AgentsManagerSelect = select( AGENTS_MANAGER_STORE );
		return store.getAgentsManagerState();
	}, [] );

	// Brings a minimized floating panel back.
	const expand = () => {
		if ( isMinimized ) {
			setIsMinimized( false );
		}
	};

	return {
		/** Whether the teaser is open, minimized or not. */
		isOpen,
		/** Whether the panel is showing: open and not minimized. */
		isPanelOpen: isChatVisible,
		setIsOpen,
		expand,
	};
}
