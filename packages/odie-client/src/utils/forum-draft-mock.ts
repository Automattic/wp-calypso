import { localizeUrl } from '@automattic/i18n-utils';
import { isTestModeEnvironment } from '@automattic/zendesk-client';
import { __ } from '@wordpress/i18n';
import type { ForumTopicResponse, Message } from '../types';

/**
 * Mock of the forum draft, for demos: `?help-center=forum-draft` opens a chat where the bot has
 * already drafted a question. Nothing is posted, so it only works in test environments and on Calypso
 * Live: a customer would think their question is on the forum.
 *
 * To remove it once the bot sends `context.forum_topic_form`, delete this file and its usages.
 */
export const isForumDraftMockEnabled = () =>
	new URLSearchParams( window.location.search ).get( 'help-center' ) === 'forum-draft' &&
	( isTestModeEnvironment() || window.location.hostname.endsWith( '.calypso.live' ) );

// The mock travels with the message, not the URL: the URL can change while the chat is open, and a
// mocked draft must never be posted for real.
export const isForumDraftMockMessage = ( message: Message ) =>
	!! message.metadata?.is_forum_draft_mock;

export const getForumDraftMockMessages = (): Message[] => [
	{
		internal_message_id: 'forum-draft-mock-question',
		content: __( 'Can you help me ask the community?', __i18n_text_domain__ ),
		role: 'user',
		type: 'message',
	},
	{
		internal_message_id: 'forum-draft-mock-reply',
		content: __(
			'I drafted a question from our chat. You can edit it before posting.',
			__i18n_text_domain__
		),
		role: 'bot',
		type: 'message',
		metadata: { is_forum_draft_mock: true },
		context: {
			site_id: null,
			flags: { hide_disclaimer_content: true, show_forum_topic_form: true },
			forum_topic_form: {
				show_form: true,
				title: __( 'Homepage shows my latest posts', __i18n_text_domain__ ),
				content: __(
					'I changed themes and my homepage now shows my latest posts. How do I get my original homepage back?',
					__i18n_text_domain__
				),
			},
		},
	},
];

export const FORUM_DRAFT_MOCK_SITE_URL = 'https://example.wordpress.com';

export const submitForumTopicMock = (): Promise< ForumTopicResponse > =>
	new Promise( ( resolve ) =>
		setTimeout(
			() =>
				resolve( {
					success: true,
					topic_ID: 1,
					topic_URL: localizeUrl( 'https://wordpress.com/forums/' ),
				} ),
			1200
		)
	);
