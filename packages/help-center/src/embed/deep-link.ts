import type { HelpCenterEmbedIntent } from './protocol';

const SUBSCRIBE_BLOCK_DOC =
	// The Help Center looks the doc up in the person's language.
	// eslint-disable-next-line wpcalypso/i18n-unlocalized-url
	'https://wordpress.com/support/wordpress-editor/blocks/subscribe-block/';

/**
 * What a link to the page asks the Help Center to open on, as `?help-center=` does where the Help
 * Center runs on the page. A link can't start a chat with a person here: it opens the chat.
 */
export function getDeepLinkIntent( search: string ): HelpCenterEmbedIntent | undefined {
	switch ( new URLSearchParams( search ).get( 'help-center' ) ) {
		case 'home':
			return {};
		case 'subscribe-block':
			return { link: SUBSCRIBE_BLOCK_DOC };
		case 'wapuu':
		case 'happiness-engineer':
			return { chat: true };
		default:
			return undefined;
	}
}
