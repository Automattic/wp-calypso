import { RefObject, useEffect, useRef, useState } from 'react';
import { useOdieAssistantContext } from '../context';

export const useAutoScroll = (
	messagesContainerRef: RefObject< HTMLDivElement | null >,
	isEnabled: boolean
): boolean => {
	const { chat, humanSupportRouting, pendingHumanSupportRequest } = useOdieAssistantContext();
	const debounceTimeoutRef = useRef< number >( 500 );
	const debounceTimeoutIdRef = useRef< number | null >( null );
	const lastChatStatus = useRef< string | null >( null );
	const [ isScrolling, setIsScrolling ] = useState( false );

	// The ongoing-conversation prompt and a routing step wait for the user at the chat's end, and grow
	// after they appear: the prompt's buttons once the open conversation loads, the step as it asks
	// its questions and turns into cards.
	const isWaitingAtEndRef = useRef( false );
	isWaitingAtEndRef.current =
		chat.messages[ chat.messages.length - 1 ]?.internal_message_id ===
			'existing-conversation-message' ||
		( !! humanSupportRouting && !! pendingHumanSupportRequest );

	useEffect( () => {
		if ( ! isEnabled ) {
			return;
		}

		const messageCount = chat.messages.length;
		if ( messageCount < 1 || [ 'loading', 'sending' ].includes( chat.status ) ) {
			return;
		}

		setIsScrolling( true );

		if ( debounceTimeoutIdRef.current ) {
			clearTimeout( debounceTimeoutIdRef.current );
		}

		const isLastMessageFromOdie =
			chat?.messages?.length > 0 && chat?.messages[ chat?.messages?.length - 1 ].role === 'bot';
		const hasOdieReplied =
			lastChatStatus.current === 'sending' && chat.status === 'loaded' && isLastMessageFromOdie;
		lastChatStatus.current = chat.status;

		debounceTimeoutIdRef.current = setTimeout( () => {
			debounceTimeoutRef.current = 0;
			requestAnimationFrame( () => {
				// The effect below keeps the chat's end in view instead.
				if ( isWaitingAtEndRef.current ) {
					setIsScrolling( false );
					return;
				}

				const messages = messagesContainerRef.current?.querySelectorAll( '.odie-chatbox-message' );
				let lastMessage = messages?.length ? messages[ messages.length - 1 ] : null;

				if ( hasOdieReplied ) {
					// After odie reply we scroll the user message since bot replies can be long
					lastMessage = messages?.length ? messages[ messages.length - 2 ] : null;
				}

				lastMessage?.scrollIntoView( { behavior: 'instant', block: 'start', inline: 'nearest' } );
				setIsScrolling( false );
			} );
		}, debounceTimeoutRef.current ) as unknown as number;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ chat.messages.length, chat.status, messagesContainerRef.current, isEnabled ] );

	// The chat scrolls above only for new messages. While something waits at its end, follow the
	// chat to its end whenever its content changes.
	useEffect( () => {
		const container = messagesContainerRef.current;
		if ( ! container ) {
			return;
		}

		const observer = new MutationObserver( () => {
			if ( isWaitingAtEndRef.current ) {
				container.scrollTo( { top: container.scrollHeight, behavior: 'smooth' } );
			}
		} );
		observer.observe( container, { childList: true, subtree: true } );
		return () => observer.disconnect();
	}, [ messagesContainerRef ] );

	return isScrolling;
};
