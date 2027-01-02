import type { ForumDraft, Message } from '../types';

/**
 * Get the forum question the bot drafted, sent with the reply that sends the user to the forums.
 * @param message - The message to check.
 * @returns The draft, or undefined when the message doesn't have one to show.
 */
export const getForumDraft = ( message: Message ): ForumDraft | undefined => {
	const form = message.context?.forum_topic_form as
		Partial< ForumDraft & { show_form: boolean } > | null | undefined;

	if (
		message.role !== 'bot' ||
		! message.context?.flags?.show_forum_topic_form ||
		! form?.show_form ||
		typeof form.title !== 'string' ||
		typeof form.content !== 'string'
	) {
		return undefined;
	}

	return {
		title: form.title,
		content: form.content,
		...( typeof form.locale === 'string' && form.locale && { locale: form.locale } ),
	};
};
