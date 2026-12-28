import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { useAgentsManagerContext } from '../contexts';
import { AGENTS_MANAGER_STORE } from '../stores';
import { isReaderChatAgent } from '../utils/is-reader-chat-agent';
import { saveReaderChatOpenState, wasReaderChatLeftOpen } from '../utils/reader-chat-open-state';
import type { AgentsManagerSelect } from '@automattic/data-stores';

/**
 * Persists the reader-chat open state across page navigations.
 *
 * Reader-chat runs on public blog frontends where `AGENTS_MANAGER_STORE` is
 * in-memory only, so a fresh page load resets `isOpen` to false. Restore the
 * saved flag on first mount and save it on every toggle. No-op for other
 * agents, whose state is server-backed.
 */
export default function useReaderChatPersistence(): void {
	const { agentConfig } = useAgentsManagerContext();
	// No-op until the agent config is ready; `isReaderChatAgent( '' )` is false.
	const agentId = agentConfig?.agentId ?? '';

	const isReaderChat = isReaderChatAgent( agentId );

	const { setIsOpen } = useDispatch( AGENTS_MANAGER_STORE );
	const isOpen = useSelect(
		( select ) => ( select( AGENTS_MANAGER_STORE ) as AgentsManagerSelect ).getIsOpen(),
		[]
	);

	// Restore on first mount.
	useEffect( () => {
		if ( isReaderChat && ! isOpen && wasReaderChatLeftOpen( agentId ) ) {
			setIsOpen( true, false );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Write on every toggle.
	useEffect( () => {
		if ( isReaderChat ) {
			saveReaderChatOpenState( agentId, isOpen );
		}
	}, [ isOpen, isReaderChat, agentId ] );
}
