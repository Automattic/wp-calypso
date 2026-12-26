import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import { getAgentIntro, type AgentIntro } from '../utils/agent-intro';

interface UseAgentIntroOptions {
	enabled: boolean;
	/** The chat has no messages and isn't loading any. */
	isChatEmpty: boolean;
	submitMessage: ( message: string ) => Promise< void >;
}

interface UseAgentIntroResult {
	/** What the host asked for, whether or not the chat offers it right now. Null when it didn't ask. */
	requestedIntro: AgentIntro | null;
	/** The introduction to offer in the empty chat, or null. */
	intro: AgentIntro | null;
	/** The button was pressed and its message isn't in the chat yet. */
	isStarting: boolean;
	startIntro: () => void;
}

/**
 * The agent's introduction for a site that hasn't used it: the empty chat offers a
 * button, and pressing it sends the first message for the user, so the agent opens
 * the conversation. The host asks for it with `agentsManagerData.agentIntro`.
 */
export function useAgentIntro( {
	enabled,
	isChatEmpty,
	submitMessage,
}: UseAgentIntroOptions ): UseAgentIntroResult {
	const requestedIntro = useMemo( () => ( enabled ? getAgentIntro() : null ), [ enabled ] );
	const [ isStarting, setIsStarting ] = useState( false );

	// The message arrived. A later empty chat, such as a new one, offers the introduction again.
	useEffect( () => {
		if ( ! isChatEmpty ) {
			setIsStarting( false );
		}
	}, [ isChatEmpty ] );

	const startIntro = useCallback( () => {
		if ( ! requestedIntro || isStarting ) {
			return;
		}

		setIsStarting( true );
		submitMessage( requestedIntro.prompt ).catch( ( error: unknown ) => {
			// eslint-disable-next-line no-console
			console.error( '[AgentsManager] The introduction could not start.', error );
			// Offer it again: nothing was sent.
			setIsStarting( false );
		} );
	}, [ requestedIntro, isStarting, submitMessage ] );

	return {
		requestedIntro,
		intro: requestedIntro && isChatEmpty ? requestedIntro : null,
		isStarting,
		startIntro,
	};
}
