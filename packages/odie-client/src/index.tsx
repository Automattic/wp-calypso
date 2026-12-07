import { useEffect, useId, useState } from 'react';
import { AiDisclosureLine } from './components/ai-disclosure-line';
import { ClosedConversationFooter } from './components/closed-conversation-footer';
import { MessagesContainer } from './components/message/messages-container';
import { OdieSendMessageButton } from './components/send-message-input';
import { useOdieAssistantContext, OdieAssistantProvider } from './context';
import { useCurrentSupportInteraction } from './data/use-current-support-interaction';
import { useIsPendingDirectChat } from './hooks/use-is-pending-direct-chat';
import { useOpenLiveInteractions } from './hooks/use-open-interaction-status-map';
import { usePollForDelayedReplies } from './hooks/use-poll-for-delayed-replies';
import { useRefreshChatOnFocus } from './hooks/use-refresh-chat-on-focus';
import { useTrackChatPanelClosed } from './hooks/use-track-chat-panel-closed';
import {
	hasCSATMessage,
	interactionHasEnded,
	isStaleOdieChat,
	shouldShowAiDisclosureLine,
} from './utils';

import './style.scss';

export const OdieAssistant: React.FC = () => {
	const { trackEvent, currentUser, chat, aiDisclosureLine } = useOdieAssistantContext();
	const aiDisclosureId = useId();
	// What the routing step shows in the message box while it waits on the user.
	const [ inputHint, setInputHint ] = useState< string | null >( null );
	useRefreshChatOnFocus();
	usePollForDelayedReplies();
	useTrackChatPanelClosed();
	const { data: currentSupportInteraction, isLoading: isLoadingInteraction } =
		useCurrentSupportInteraction();
	const chatHasCSATMessage = hasCSATMessage( chat );
	// Until the interaction and its history are in, we can't tell a writable chat from a closed
	// one. Render neither footer rather than guessing and swapping one for the other.
	const isChatPending =
		isLoadingInteraction || ( chat?.status === 'loading' && ! chat?.messages?.length );
	const showClosedConversationFooter =
		chatHasCSATMessage ||
		interactionHasEnded( currentSupportInteraction ) ||
		isStaleOdieChat( chat );
	const isPendingDirectChat = useIsPendingDirectChat();
	const showAiDisclosureLine = shouldShowAiDisclosureLine( {
		chat,
		interaction: currentSupportInteraction,
		isChatPending,
		isPendingDirectChat,
	} );

	const currentUuid = currentSupportInteraction?.uuid;
	const { mostRecentSupportInteractionId, openCount } = useOpenLiveInteractions( currentUuid );

	// Show the link only when at least one other live chat exists and the target is
	// known. Require currentUuid to be loaded so we know the exclusion was applied.
	// Use truthy checks: an empty string is not a valid target.
	// Also guard defensively that the resolved target isn't the current interaction.
	const openChatTarget =
		showClosedConversationFooter &&
		openCount >= 1 &&
		!! mostRecentSupportInteractionId &&
		!! currentUuid &&
		mostRecentSupportInteractionId !== currentUuid
			? mostRecentSupportInteractionId
			: null;

	useEffect( () => {
		trackEvent( 'chatbox_view' );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	return (
		<div className="chatbox">
			{ showAiDisclosureLine && (
				<AiDisclosureLine id={ aiDisclosureId } line={ aiDisclosureLine } />
			) }
			<div className="chat-box-message-container" id="odie-messages-container">
				<MessagesContainer currentUser={ currentUser } setInputHint={ setInputHint } />
			</div>
			{ ! isChatPending &&
				( showClosedConversationFooter ? (
					<ClosedConversationFooter
						currentInteractionId={ currentUuid }
						targetInteractionId={ openChatTarget }
					/>
				) : (
					<OdieSendMessageButton
						aiDisclosureId={ showAiDisclosureLine ? aiDisclosureId : undefined }
						inputHint={ inputHint }
					/>
				) ) }
		</div>
	);
};
export { GetSupport } from './components/message/get-support';
export {
	isOnWooCommerceCom,
	isWooCommerceComLink,
} from './components/message/utils/is-woocommerce-com-link';
export { useCheckoutSupportVariation } from './hooks/use-checkout-support-variation';

export default OdieAssistantProvider;
export { useOdieAssistantContext } from './context';
export type { Conversations, OdieConversation, OdieMessage, SupportInteraction } from './types';
export type { ZendeskConversation, ZendeskMessage } from '@automattic/zendesk-client';
export { convertOdieChatToOdieConversation } from './utils/chat-utils';
export * from './types';
