import { getSupportDocLink } from './support-doc';
import type { HelpCenterEmbedIntent } from './protocol';

/**
 * Keeps what a site, or a link to the Help Center's own page, asks it to open to what either may
 * ask for: a support doc, the chat, or the Help Center as the person left it.
 */
export function readEmbedIntent( intent: unknown ): HelpCenterEmbedIntent {
	const { link, postId, chat } = ( intent && typeof intent === 'object' ? intent : {} ) as Record<
		string,
		unknown
	>;
	const doc = getSupportDocLink( typeof link === 'string' ? link : undefined );

	if ( doc ) {
		const id = Number( postId );

		return { link: doc, ...( Number.isSafeInteger( id ) && id > 0 ? { postId: id } : {} ) };
	}

	return chat === true ? { chat: true } : {};
}
