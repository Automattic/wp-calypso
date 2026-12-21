import {
	getConversationLimitReachedMessage,
	getOdieForwardToForumsMessage,
	getOdieForwardToZendeskMessage,
	getOdieThirdPartyMessageContent,
	getOdieEmailFallbackMessageContent,
	getOdieErrorMessage,
	getOdieErrorMessageNonEligible,
	getOdieZendeskConnectionErrorMessageContent,
} from '../../constants';
import { useOdieAssistantContext } from '../../context';
import { useCurrentSupportInteraction } from '../../data/use-current-support-interaction';
import { useOpenLiveInteractions } from '../../hooks/use-open-interaction-status-map';
import {
	interactionHasZendeskEvent,
	getIsRequestingHumanSupport,
	getIsLastBotMessage,
	getIsErrorMessage,
	isStaleOdieChat,
} from '../../utils';
import { isAttachment } from '../../utils/csat';
import BotMessageActions from './bot-message-actions';
import CustomALink from './custom-a-link';
import { GetSupport } from './get-support';
import { MarkdownOrChildren } from './mardown-or-children';
import Sources from './sources';
import type { Message } from '../../types';

const getDisplayMessage = (
	userHasRecentOpenConversation: boolean,
	isUserEligibleForPaidSupport: boolean,
	canConnectToZendesk: boolean,
	forceEmailSupport?: boolean,
	isChatRestricted?: boolean,
	isErrorMessage?: boolean,
	isChatLoaded?: boolean
) => {
	if ( isUserEligibleForPaidSupport && ! canConnectToZendesk ) {
		return getOdieThirdPartyMessageContent();
	}

	if ( isUserEligibleForPaidSupport && forceEmailSupport ) {
		return getOdieEmailFallbackMessageContent( isChatRestricted );
	}

	if ( isErrorMessage && ! isUserEligibleForPaidSupport ) {
		return getOdieErrorMessageNonEligible();
	}

	const forwardMessage = isUserEligibleForPaidSupport
		? getOdieForwardToZendeskMessage( userHasRecentOpenConversation )
		: getOdieForwardToForumsMessage();

	if ( isErrorMessage ) {
		return getOdieErrorMessage();
	}

	if ( isUserEligibleForPaidSupport && ! isChatLoaded ) {
		return getOdieZendeskConnectionErrorMessageContent();
	}

	return forwardMessage;
};

export const UserMessage = ( {
	message,
	isMessageWithEscalationOption = false,
}: {
	message: Message;
	isMessageWithEscalationOption?: boolean;
} ) => {
	const {
		isUserEligibleForPaidSupport,
		trackEvent,
		canConnectToZendesk,
		forceEmailSupport,
		isChatRestricted,
		isChatLoaded,
		chat,
		humanSupportRouting,
	} = useOdieAssistantContext();

	const { data: currentSupportInteraction } = useCurrentSupportInteraction();
	const isRequestingHumanSupport = getIsRequestingHumanSupport( message );
	const isLastBotMessage = getIsLastBotMessage( chat, message );
	const { mostRecentSupportInteractionId: hasRecentOpenConversation, hasReachedLimit } =
		useOpenLiveInteractions();
	const isErrorMessage = getIsErrorMessage( message );
	const isMessageShowingDisclaimer =
		message.context?.question_tags?.inquiry_type !== 'request-for-human-support';

	// A stale chat can't be replied to, so escalating out of it would open a live conversation
	// hanging off an abandoned interaction. The closed footer is the only way forward.
	const showGetSupport =
		isLastBotMessage && ( isRequestingHumanSupport || isErrorMessage ) && ! isStaleOdieChat( chat );
	const showActionButtons = ! isRequestingHumanSupport && ! isErrorMessage;

	const messageContent = () => {
		if ( ! isRequestingHumanSupport ) {
			return message.content;
		}

		if ( chat.provider === 'zendesk' ) {
			return '';
		}

		// Only when GetSupport offers the open conversations: when support is email-only or the
		// chat client hasn't loaded, it offers email, and without paid support, the forums.
		if ( hasReachedLimit && isUserEligibleForPaidSupport && ! forceEmailSupport && isChatLoaded ) {
			return getConversationLimitReachedMessage().content;
		}

		// A routing step takes the request even when the chat can't start, so offer a person.
		if ( humanSupportRouting && ! isErrorMessage ) {
			return getOdieForwardToZendeskMessage( !! hasRecentOpenConversation );
		}

		return getDisplayMessage(
			!! hasRecentOpenConversation,
			isUserEligibleForPaidSupport,
			canConnectToZendesk,
			forceEmailSupport,
			isChatRestricted,
			message?.context?.flags?.is_error_message,
			isChatLoaded
		);
	};

	return (
		<>
			<div className="odie-chatbox-message__content">
				<MarkdownOrChildren
					messageContent={ messageContent() }
					allowImages={ isAttachment( message ) }
					components={ {
						a: ( props: React.ComponentProps< 'a' > ) => <CustomALink { ...props } />,
					} }
				/>
			</div>
			{ !! message.context?.file_parts?.length && (
				<ul className="odie-chatbox-message__files">
					{ message.context.file_parts.map( ( { name, uri } ) => (
						<li key={ uri }>{ name || uri.split( '/' ).pop() }</li>
					) ) }
				</ul>
			) }
			{ isMessageWithEscalationOption && (
				<>
					{ showGetSupport && (
						<GetSupport
							onShow={ ( destinations ) => {
								trackEvent( 'chat_get_support_shown', {
									location: 'user-message',
									destinations: destinations.join( ',' ),
								} );
							} }
							onClickAdditionalEvent={ ( destination, props ) => {
								trackEvent( 'chat_get_support', {
									location: 'user-message',
									destination,
									...props,
								} );
							} }
						/>
					) }{ ' ' }
					{ showActionButtons && (
						<>
							{ ! interactionHasZendeskEvent( currentSupportInteraction ) && (
								<BotMessageActions message={ message } />
							) }
							{ !! message.context?.sources?.length && (
								<div className="chat-feedback-wrapper">
									<Sources
										message={ message }
										isMessageShowingDisclaimer={ isMessageShowingDisclaimer }
									/>
								</div>
							) }
						</>
					) }
				</>
			) }
		</>
	);
};
