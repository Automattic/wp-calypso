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
	// its questions and turns into cards. The prompt is a bot hand-off: in a reopened chat, the bot's
	// saved reply shows as it.
	const latestMessage = chat.messages[ chat.messages.length - 1 ];
	const isWaitingAtEndRef = useRef( false );
	isWaitingAtEndRef.current =
		( latestMessage?.role === 'bot' &&
			!! latestMessage.context?.flags?.forward_to_human_support ) ||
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
	// chat to its end as that grows, and as the chat gets shorter, as when the window does.
	useEffect( () => {
		const container = messagesContainerRef.current;
		if ( ! container ) {
			return;
		}

		const scrollToEnd = () =>
			container.scrollTo( { top: container.scrollHeight, behavior: 'smooth' } );

		const mutationObserver = new MutationObserver( ( records ) => {
			if ( ! isWaitingAtEndRef.current ) {
				return;
			}

			const messages = container.querySelectorAll( '.odie-chatbox-message' );
			const latestMessage = messages[ messages.length - 1 ];
			// Only changes in or after the latest message: copying or rating an earlier one changes it
			// too, while the user may be reading it.
			const isAtEnd = ( { target }: MutationRecord ) =>
				! latestMessage ||
				target.contains( latestMessage ) ||
				latestMessage.contains( target ) ||
				!! ( latestMessage.compareDocumentPosition( target ) & Node.DOCUMENT_POSITION_FOLLOWING );

			if ( records.some( isAtEnd ) ) {
				scrollToEnd();
			}
		} );
		mutationObserver.observe( container, { childList: true, subtree: true } );

		const resizeObserver =
			typeof ResizeObserver !== 'undefined'
				? new ResizeObserver( () => isWaitingAtEndRef.current && scrollToEnd() )
				: null;
		resizeObserver?.observe( container );

		return () => {
			mutationObserver.disconnect();
			resizeObserver?.disconnect();
		};
	}, [ messagesContainerRef ] );

	return isScrolling;
};
