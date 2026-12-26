import { BigSkyLogo } from '@automattic/components';
import { zendeskMessageConverter } from '@automattic/zendesk-client';
import clsx from 'clsx';
import { useOdieAssistantContext } from '../../context';
import { hasSubmittedCSATRating, isCSATMessage, isZendeskSurveyMessage } from '../../utils';
import { isForumDraftMockMessage } from '../../utils/forum-draft-mock';
import { getForumDraft } from '../../utils/get-forum-draft';
import { FeedbackForm } from './feedback-form';
import { ForumDraft } from './forum-draft';
import { IntroductionMessage } from './introduction-message/introduction-message';
import MarkdownOrChildren from './mardown-or-children';
import { UserMessage } from './user-message';
import { getMessageUniqueIdentifier } from './utils/get-message-unique-identifier';
import { ZendeskSurveyRating } from './zendesk-survey-rating';
import type { Message } from '../../types';
import type { ZendeskMessage } from '@automattic/zendesk-client';

export const MessageContent = ( {
	message,
	header,
}: {
	message: Message;
	header?: React.ReactNode;
} ) => {
	const isFeedbackMessage = isCSATMessage( message );
	const isSurveyMessage = isZendeskSurveyMessage( message );
	const messageClasses = clsx(
		'odie-chatbox-message',
		'agenttic',
		`odie-chatbox-message-${ message.role }`,
		`odie-chatbox-message-${ message.type ?? 'message' }`,
		// `received` timestamp is assigned on the server. it's existence means the message was successfully sent.
		// Checking for the temporary id means the message is a ZD message.
		{
			'is-sending': message.role === 'user' && ! message.received && message.metadata?.temporary_id,
		},
		{
			'odie-chatbox-message-conversation-feedback': isFeedbackMessage || isSurveyMessage,
		}
	);
	const { chat } = useOdieAssistantContext();
	const forumDraft = getForumDraft( message );

	const displayCSAT = ! hasSubmittedCSATRating( chat );

	const isMessageWithEscalationOption =
		message.role === 'bot' &&
		! (
			message.context?.flags?.hide_disclaimer_content ||
			message.context?.question_tags?.inquiry_type === 'user-is-greeting'
		);

	// This will parse text messages sent from users to Zendesk.
	const parseTextMessage = ( message: Message ): Message => {
		const zendeskMessage = {
			type: 'text',
			text: message.content,
			role: message.role,
		} as ZendeskMessage;
		return zendeskMessageConverter( zendeskMessage );
	};

	const shouldParseMessage = () => {
		return ( message.type === 'message' || message.message_id ) && message.role === 'user';
	};

	// message type === message are messages being sent from users to zendesk.
	// They need to be parsed to markdown to appear nicely.
	const markdownMessageContent = shouldParseMessage() ? parseTextMessage( message ) : message;

	return (
		<div className={ messageClasses }>
			{ header && <div className="message-header business">{ header }</div> }
			{ forumDraft && <BigSkyLogo.CentralLogo heartless size={ 32 } fill="#3858E9" /> }
			{ message.type === 'error' && <MarkdownOrChildren messageContent={ message.content } /> }
			{ ( [ 'message', 'image', 'image-placeholder', 'file', 'file-placeholder', 'text' ].includes(
				message.type
			) ||
				! message.type ) && (
				<UserMessage
					message={ markdownMessageContent }
					isMessageWithEscalationOption={ isMessageWithEscalationOption }
				/>
			) }
			{ forumDraft && (
				<ForumDraft
					draft={ forumDraft }
					messageId={ getMessageUniqueIdentifier( message ) }
					isMock={ isForumDraftMockMessage( message ) }
				/>
			) }
			{ message.type === 'introduction' && (
				<IntroductionMessage
					content={ message.content }
					isFromAi={ message.context?.flags?.show_ai_avatar !== false }
				/>
			) }
			{ displayCSAT && isFeedbackMessage && message.feedbackOptions && (
				<FeedbackForm chatFeedbackOptions={ message?.feedbackOptions } />
			) }
			{ isSurveyMessage && message.feedbackOptions?.[ 0 ] && (
				<ZendeskSurveyRating action={ message.feedbackOptions[ 0 ] } />
			) }
		</div>
	);
};
