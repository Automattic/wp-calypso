import type { ForumDraft, Message } from '../types';

/**
 * Get the forum question the bot drafted, sent in its reply's data as `{ title, content }`.
 * @param message - The message to check.
 * @returns The draft, or undefined when the message doesn't have a valid one.
 */
export const getForumDraft = ( message: Message ): ForumDraft | undefined => {
	const draft = message.context?.forum_draft as Partial< ForumDraft > | null | undefined;

	if (
		message.role !== 'bot' ||
		typeof draft?.title !== 'string' ||
		typeof draft?.content !== 'string'
	) {
		return undefined;
	}

	return { title: draft.title, content: draft.content };
};
