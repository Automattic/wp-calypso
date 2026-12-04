import { HelpCenter } from '@automattic/data-stores';
import { isTestModeEnvironment } from '@automattic/zendesk-client';
import { __, sprintf } from '@wordpress/i18n';
import { PLANS_PRESALES_INTRO_MESSAGE } from './presales-constants';
import type { Message } from './types';
declare const __i18n_text_domain__: string;

type HasEnTranslation = ( single: string, context?: string, domain?: string ) => boolean;

export const PLANS_PRESALES_LAUNCHER_CONTEXT = HelpCenter.PLANS_PRESALES_LAUNCHER_CONTEXT;

export { PLANS_PRESALES_INTRO_MESSAGE } from './presales-constants';

// Single gate for the presales surface, so greeting, title, and chips switch together per locale.
export const isPlansPresalesExperience = (
	launcherContext?: string,
	hasEnTranslation?: HasEnTranslation
): boolean =>
	launcherContext === PLANS_PRESALES_LAUNCHER_CONTEXT &&
	!! hasEnTranslation?.( PLANS_PRESALES_INTRO_MESSAGE, undefined, __i18n_text_domain__ );

export const getOdieErrorMessage = (): string =>
	__(
		"Sorry, I'm offline right now. Leave our Support team a note and they'll get back to you as soon as possible.",
		__i18n_text_domain__
	);

export const getOdieErrorMessageUnknownError = (): string =>
	__( 'Sorry, an unknown error occurred. Please try again later.', __i18n_text_domain__ );

export const getOdieErrorMessageNonEligible = (): string =>
	__(
		'Sorry, I am offline right now. Come back later or ask for help in our forums:',
		__i18n_text_domain__
	);

export const getOdieRateLimitMessageContent = (): string =>
	__(
		"Hi there! You've hit your AI usage limit. Upgrade your plan for unlimited Wapuu support! You can still get user support using the buttons below.",
		__i18n_text_domain__
	);

export const getOdieRateLimitMessage = (): Message => ( {
	content: getOdieRateLimitMessageContent(),
	role: 'bot',
	type: 'message',
} );

export const getOdieForwardToForumsMessage = (): string =>
	__(
		'It sounds like you want to talk to a human. Human support is only available for our [paid plans](https://wordpress.com/pricing/). For community support, visit our forums:',
		__i18n_text_domain__
	);

export const getOdieForwardToZendeskMessage = ( userHasRecentOpenConversation: boolean ): string =>
	userHasRecentOpenConversation
		? __(
				'We noticed you have an ongoing conversation. Would you like to continue it?',
				__i18n_text_domain__
			)
		: __(
				'Would you like to continue your conversation with a support agent?',
				__i18n_text_domain__
			);

export const getOdieTransferMessages = (
	hasEnTranslation: HasEnTranslation = () => true,
	// The user went straight to a human, so there's no request or AI chat to refer back to.
	isDirectChat = false
): Message[] => {
	const isTestMode = isTestModeEnvironment();

	const baseMessage = {
		content:
			__( 'No problem. Help is on the way!', __i18n_text_domain__ ) +
			( isTestMode ? ' (staging)' : '' ),
		role: 'bot' as const,
		type: 'message' as const,
		context: {
			flags: {
				hide_disclaimer_content: true,
				show_ai_avatar: false,
			},
			site_id: null,
		},
	};

	const sandboxMessage = {
		content: __(
			'This is the Sandbox version of Zendesk. You will not be redirected to a support agent. If you want to test the real experience and be connected to a support agent, you need to be unproxied.',
			__i18n_text_domain__
		),
		role: 'bot' as const,
		type: 'message' as const,
		context: {
			flags: {
				hide_disclaimer_content: true,
				show_ai_avatar: false,
			},
			site_id: null,
		},
	};

	const replyMessage = {
		content: hasEnTranslation(
			'A Happiness Engineer will reply as soon as they are available, either here or by email.',
			undefined,
			__i18n_text_domain__
		)
			? __(
					'A Happiness Engineer will reply as soon as they are available, either here or by email.',
					__i18n_text_domain__
				)
			: __(
					"We're connecting you with our support team. A Happiness Engineer will join the chat as soon as they're available.",
					__i18n_text_domain__
				),
		role: 'bot' as const,
		type: 'message' as const,
		context: {
			flags: {
				hide_disclaimer_content: true,
				show_ai_avatar: false,
			},
			site_id: null,
		},
	};

	if ( isDirectChat ) {
		return [
			isTestMode ? sandboxMessage : replyMessage,
			// Until this is translated, the message before it stands on its own.
			...( hasEnTranslation(
				'Tell us what you need help with while you wait.',
				undefined,
				__i18n_text_domain__
			)
				? [
						{
							content: __(
								'Tell us what you need help with while you wait.',
								__i18n_text_domain__
							),
							role: 'bot' as const,
							type: 'message' as const,
							context: {
								flags: {
									hide_disclaimer_content: true,
									show_ai_avatar: false,
								},
								site_id: null,
							},
						},
					]
				: [] ),
		];
	}

	if ( isTestMode ) {
		return [ baseMessage, sandboxMessage ];
	}

	return [
		baseMessage,
		replyMessage,
		{
			content: hasEnTranslation(
				'They can see this conversation, so please add any other details that may help.',
				undefined,
				__i18n_text_domain__
			)
				? __(
						'They can see this conversation, so please add any other details that may help.',
						__i18n_text_domain__
					)
				: __(
						'They can see your chat with our AI assistant but please share any extra details while you wait so we can assist you better.',
						__i18n_text_domain__
					),
			role: 'bot' as const,
			type: 'message' as const,
			context: {
				flags: {
					hide_disclaimer_content: true,
					show_ai_avatar: false,
				},
				site_id: null,
			},
		},
	];
};

export const getOdieThirdPartyMessageContent = (): string =>
	`${ __(
		'I’m happy to connect you to a human! However, it looks like 3rd party cookies are disabled in your browser. Please turn them on for our live chat to work properly. [Use our guide](https://wordpress.com/support/third-party-cookies/)',
		__i18n_text_domain__
	) } \n\n ${ __(
		'Once you’re done, you can come back here and ask me to speak with a human. I’ll connect you to our support right away.',
		__i18n_text_domain__
	) }`;

// Points to the email button below it, so users who want a person don't keep asking the bot.
export const getOdieEmailFallbackMessageContent = ( isChatRestricted = false ): string =>
	isChatRestricted
		? __(
				"Sorry, our human chat support isn't available. Use the button below to email our support team, and they'll get back to you.",
				__i18n_text_domain__
			)
		: __(
				"Sorry, our human chat support is down for maintenance. Use the button below to email our support team, and they'll get back to you.",
				__i18n_text_domain__
			);

export const getOdieEmailFallbackMessage = (): Message => ( {
	content: getOdieEmailFallbackMessageContent(),
	role: 'bot',
	type: 'message',
	context: {
		flags: {
			forward_to_human_support: true,
		},
		question_tags: {
			inquiry_type: 'request-for-human-support',
		},
		site_id: null,
	},
} );

export const getExistingConversationMessage = (): Message => ( {
	content: '',
	role: 'bot',
	internal_message_id: 'existing-conversation-message',
	type: 'message',
	context: {
		question_tags: {
			inquiry_type: 'request-for-human-support',
		},
		flags: {
			forward_to_human_support: true,
		},
		site_id: null,
	},
} );

export const getConversationLimitReachedMessage = (): Message => ( {
	content: __(
		'We noticed you have other open conversations. Would you like to see them?',
		__i18n_text_domain__
	),
	role: 'bot',
	internal_message_id: 'conversation-limit-reached-message',
	type: 'message',
	context: {
		question_tags: {
			inquiry_type: 'request-for-human-support',
		},
		flags: {
			forward_to_human_support: true,
		},
		site_id: null,
	},
} );

const getOdieIntroMessage = (
	launcherContext?: string,
	hasEnTranslation?: HasEnTranslation
): string => {
	if ( isPlansPresalesExperience( launcherContext, hasEnTranslation ) ) {
		return __(
			"Not sure which plan fits? Tell me what kind of site you're building, and I'll help you choose.",
			__i18n_text_domain__
		);
	}

	return hasEnTranslation?.(
		"I'm your personal Support Assistant. I can help with any questions about your site or account.",
		undefined,
		__i18n_text_domain__
	)
		? __(
				"I'm your personal Support Assistant. I can help with any questions about your site or account.",
				__i18n_text_domain__
			)
		: __(
				"I'm your personal AI assistant. I can help with any questions about your site or account.",
				__i18n_text_domain__
			);
};

// The bold "Howdy" line that opens a greeting.
const getHowdyHeading = ( displayName: string ): string =>
	`**${ sprintf(
		/* translators: %(name)s: the user's display name */
		__( 'Howdy %(name)s', __i18n_text_domain__ ),
		{
			/* translators: fallback used when the user's display name isn't available */
			name: displayName || __( 'there', __i18n_text_domain__ ),
		}
	).trim() } 👋**`;

export const getOdieInitialMessage = (
	displayName: string,
	hasEnTranslation?: ( single: string, context?: string, domain?: string ) => boolean,
	launcherContext?: string
): Message => {
	const introMessage = getOdieIntroMessage( launcherContext, hasEnTranslation );

	return {
		content: `${ getHowdyHeading( displayName ) } \n\n ${ introMessage }`,
		role: 'bot',
		type: 'introduction',
	};
};

/**
 * Greets the user and says what happens next while a chat that goes straight to a person waits for
 * their first message. The chat shows it but doesn't keep it, so it's never sent or saved.
 */
export const getDirectChatWaitingMessage = ( displayName: string ): Message => ( {
	content: `${ getHowdyHeading( displayName ) } \n\n ${ __(
		"Send your question and a Happiness Engineer will reply as soon as they're available, here or by email.",
		__i18n_text_domain__
	) }`,
	role: 'bot',
	type: 'introduction',
	context: {
		flags: {
			// A person answers this chat, not the AI.
			show_ai_avatar: false,
		},
		site_id: null,
	},
} );

export const getErrorMessageUnknownError = (): Message => {
	return {
		content: getOdieErrorMessageUnknownError(),
		role: 'bot',
		type: 'message',
		context: {
			site_id: null,
			flags: {
				show_ai_avatar: true,
				is_error_message: true,
				forward_to_human_support: false,
			},
			question_tags: {
				inquiry_type: 'request-for-human-support',
			},
		},
	};
};

export const getErrorTryAgainLaterMessage = (): Message => {
	return {
		content: __(
			"Sorry, I couldn't connect you to our support team right now. Please try again later.",
			__i18n_text_domain__
		),
		role: 'bot',
		type: 'message',
		message_id: Math.floor( Math.random() * 1000 ),
		context: {
			site_id: null,
			flags: {
				is_error_message: true,
				forward_to_human_support: false,
			},
			question_tags: {
				inquiry_type: 'request-for-human-support',
			},
		},
	};
};

export const getOdieZendeskConnectionErrorMessageContent = (): string => {
	return __(
		"Sorry, I couldn't connect you to our support team right now. Please try again later or use the button below to reach out via email.",
		__i18n_text_domain__
	);
};

export const getOdieZendeskConnectionErrorMessage = (): Message => {
	return {
		content: getOdieZendeskConnectionErrorMessageContent(),
		role: 'bot',
		type: 'message',
		context: {
			site_id: null,
			flags: {
				is_error_message: false,
				forward_to_human_support: true,
			},
			question_tags: {
				inquiry_type: 'request-for-human-support',
			},
		},
	};
};

export const getZendeskChatStartedMetaMessage = (): Message => ( {
	content: null,
	role: 'bot',
	type: 'meta',
	internal_message_id: 'zendesk-chat-started',
	context: {
		site_id: null,
		flags: {
			hide_disclaimer_content: true,
			show_ai_avatar: false,
		},
	},
} );

export const ODIE_THUMBS_DOWN_RATING_VALUE = 0;
export const ODIE_THUMBS_UP_RATING_VALUE = 1;

// The Help Center @wordpress/data store key. Defined here rather than imported
// from @automattic/help-center (which depends back on this package, a workspace
// cycle). Mirrors STORE_KEY in @automattic/data-stores' help-center store.
export const HELP_CENTER_STORE = 'automattic/help-center';

/**
 * NOTE: NEVER CHANGE THIS VALUE.
 * This value should never be changed. Otherwise the old interactions will be broken and users will not be able to continue their conversations.
 * Before October 2025, the botSlug was an attribute of the Help Center > Odie Client. So interactions did not have a botSlug property.
 * But since #106790, interactions have their own botSlug property. The value below is used as a fallback for legacy interactions that don't have it.
 * If you change it, legacy interactions will target a new bot (not their original one) and users will not be able to continue their conversations.
 * The reason we use 'wpcom-support-chat' as fallback, because it was the only bot available in the Help Center up to October 2025.
 */
export const ODIE_DEFAULT_BOT_SLUG_LEGACY = 'wpcom-support-chat';

/**
 * New interactions will target this bot slug and store it in the interaction object. All future events of those interactions will use this bot slug.
 */
export const ODIE_NEW_INTERACTIONS_BOT_SLUG = 'wpcom-workflow-support_chat';

/**
 * Help Center bot for the Call an HE pilot. Sampled users start new chats on it, see isCallAnHESampledUser.
 */
export const ODIE_CALL_AN_HE_BOT_SLUG = 'wpcom-workflow-support_chat_call_an_he';

/**
 * The version of ODIE_NEW_INTERACTIONS_BOT_SLUG for the checkout support experiment's hybrid group,
 * which offers a Happiness Engineer sooner. Odie reads the version from the experiment's hybrid
 * variation, but that variation's value is `hybrid`, which isn't a version, so Odie falls back to
 * the default bot. It must stay a published version: Odie fails a chat that asks for one it can't use.
 */
export const CHECKOUT_SUPPORT_HYBRID_BOT_VERSION = '7.2.5';

export { ODIE_NEW_LOGGED_OUT_INTERACTIONS_BOT_SLUG } from './presales-constants';

export const ODIE_ALLOWED_BOTS = [
	ODIE_DEFAULT_BOT_SLUG_LEGACY,
	ODIE_NEW_INTERACTIONS_BOT_SLUG,
	'automattic-chat-support_a4a',
	ODIE_CALL_AN_HE_BOT_SLUG,
];
