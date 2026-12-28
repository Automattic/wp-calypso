import type { Chat } from '../types';

const MAX_SUGGESTED_REPLIES = 3;

/**
 * Get the replies the bot suggests to its latest message, ready for agenttic-ui's `Suggestions`.
 * The bot sends them in its reply's data, as strings or as `{ label, prompt }`.
 * @param chat - The chat on show.
 * @returns The suggestions, or none unless the bot's message is the last one and the chat is idle.
 */
export const getSuggestedReplies = ( chat: Chat ) => {
	const lastMessage = chat.messages?.at( -1 );
	const suggestions: unknown = lastMessage?.context?.suggestions;

	if (
		chat.provider !== 'odie' ||
		chat.status !== 'loaded' ||
		lastMessage?.role !== 'bot' ||
		lastMessage.context?.flags?.forward_to_human_support ||
		! Array.isArray( suggestions )
	) {
		return [];
	}

	return suggestions
		.map( ( suggestion ) =>
			typeof suggestion === 'string'
				? { label: suggestion, prompt: suggestion }
				: { label: suggestion?.label, prompt: suggestion?.prompt ?? suggestion?.label }
		)
		.filter(
			( { label, prompt } ) =>
				typeof label === 'string' && !! label && typeof prompt === 'string' && !! prompt
		)
		.slice( 0, MAX_SUGGESTED_REPLIES )
		.map( ( suggestion, index ) => ( { id: `suggested-reply-${ index }`, ...suggestion } ) );
};
