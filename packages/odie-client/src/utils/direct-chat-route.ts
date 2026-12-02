import { addQueryArgs } from '@wordpress/url';

/**
 * Asks a chat that goes straight to a person to start with the user's first message rather than
 * when it opens, so opening the Help Center doesn't make an empty ticket.
 */
export const START_ON_MESSAGE_PARAM = 'start-on-message';

/**
 * The Help Center route to a chat that goes straight to a person and starts with the user's first
 * message. It only needs `@wordpress/url`, so code outside the Help Center can use it without
 * loading the chat.
 * @param site The site the chat is about, when there is one.
 * @param site.siteUrl Its URL.
 * @param site.siteId Its ID.
 * @returns The route.
 */
export const getDirectChatRoute = ( {
	siteUrl,
	siteId,
}: {
	siteUrl?: string | null;
	siteId?: string | number | null;
} = {} ) =>
	addQueryArgs( '/odie', {
		provider: 'zendesk',
		siteUrl: siteUrl ?? undefined,
		siteId: siteId ?? undefined,
		[ START_ON_MESSAGE_PARAM ]: 1,
	} );
