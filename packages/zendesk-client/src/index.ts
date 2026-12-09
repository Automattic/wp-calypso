export { useZendeskMessagingBindings } from './use-zendesk-messaging-bindings';
export { useLoadZendeskMessaging } from './use-load-zendesk-messaging';
export { useCanConnectToZendeskMessaging } from './use-can-connect-to-zendesk-messaging';
export {
	useAuthenticateZendeskMessaging,
	fetchMessagingAuth,
} from './use-authenticate-zendesk-messaging';
export { useZendeskMessagingAvailability } from './use-zendesk-messaging-availability';
export { useRateChat } from './use-rate-chat';
export { useRateSurveyResponse } from './use-rate-survey-response';
export type { SurveyReasonOption, SurveyReasonQuestion } from './use-rate-survey-response';
export { useUpdateZendeskUserFields } from './use-update-zendesk-user-fields';
export {
	requestClassificationTags,
	type ClassificationResult,
	type ClassificationStatus,
} from './request-classification-tags';
export { useAttachFileToConversation } from './use-attach-file';
export { useGetUnreadConversations } from './use-get-unread-conversations';
export { useGetZendeskConversation } from './use-get-zendesk-conversation';
export {
	useGetZendeskConversationHistory,
	getZendeskConversationHistoryQueryKey,
} from './use-get-zendesk-conversation-history';
export { calculateUnread } from './use-get-unread-conversations';

export { getTicketFieldMetadata } from './ticket-field-metadata';
export type { ZendeskTicketFields } from './ticket-field-metadata';
export {
	isTestModeEnvironment,
	getSmoochIntegrationId,
	getBadRatingReasons,
	isCsatTriggerMessage,
	isZendeskSurveyMessage,
	getZendeskSurveyResponseId,
	getSurveyResponseRatingMetadataKey,
} from './util';
export {
	addUnreadReplyToDocumentTitle,
	getDocumentTitleWithoutUnreadReplies,
	removeUnreadRepliesFromDocumentTitle,
} from './unread-document-title';

export {
	ZENDESK_CUSTOM_FIELD_AI_CHAT_ID,
	ZENDESK_CUSTOM_FIELD_PRODUCT,
	ZENDESK_CUSTOM_FIELD_WEBSITE_URL,
	ZENDESK_SOURCE_URL_TICKET_FIELD_ID,
	ZENDESK_STAGING_SUPPORT_CHAT_KEY,
	ZENDESK_SUPPORT_CHAT_KEY,
	SMOOCH_INTEGRATION_ID,
	SMOOCH_INTEGRATION_ID_CUSTOM,
	SMOOCH_INTEGRATION_ID_STAGING,
} from './constants';
export type * from './types';
export { zendeskMessageConverter } from './zendesk-message-converter';
export { useManagedZendeskChat } from './use-managed-zendesk-chat';
export { useConnectionStatusNotice } from './use-connection-status-notice';
export { useGetZendeskConversations } from './use-managed-zendesk-chat';
export { CSATForm } from './components/csat-form';
export type { CSATFormProps } from './components/csat-form';
export { ThumbsUpIcon } from './components/thumbs-up-icon';
export { ThumbsDownIcon } from './components/thumbs-down-icon';
