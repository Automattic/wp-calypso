import type { Chat, Message } from '../types';

export const withoutStreamingMessage = ( messages: Message[] ) =>
	messages.filter( ( message ) => ! message.isStreaming );

/**
 * Show the reply received so far. The finished reply replaces it. A chat that isn't waiting for a
 * reply stays as it is: the user opened another one while the reply was arriving.
 * @param chat - The chat the reply is for.
 * @param content - All the text received so far.
 * @param id - Identifies the reply while it streams.
 * @returns The chat with the partial reply.
 */
export const withStreamingMessage = ( chat: Chat, content: string, id: string ): Chat =>
	chat.provider === 'odie' && chat.status === 'sending'
		? {
				...chat,
				messages: [
					...withoutStreamingMessage( chat.messages ),
					{
						content,
						internal_message_id: id,
						role: 'bot',
						type: 'message',
						isStreaming: true,
					},
				],
			}
		: chat;
