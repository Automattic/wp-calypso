import apiFetch from '@wordpress/api-fetch';
import wpcomRequest, { canAccessWpcomApis } from 'wpcom-proxy-request';
import { fetchOdieChat } from './use-odie-chat';
import type { AgentFile, Chat, Context, ReturnedChat } from '../types';
import type { FilePart, Message as AgentMessage, TaskUpdate } from '@automattic/agenttic-client';

const API_URL = 'https://public-api.wordpress.com/wpcom/v2';
// Each update renders the whole chat, so show the text at most this often.
const TEXT_UPDATE_INTERVAL_MS = 100;
const TOKEN_LIFETIME_MS = 25 * 60 * 1000;

// Loaded on demand, because only chats that use the agent endpoint need it.
const loadAgentClient = () =>
	import( /* webpackChunkName: "odie-agent-client" */ '@automattic/agenttic-client' );

/**
 * Load the client before a message is sent, while the message can still go to `/odie/chat` instead.
 */
export const canLoadAgentClient = () =>
	loadAgentClient().then(
		() => true,
		() => false
	);

// Kept in memory only: hosts persist their React Query cache, and a token must not be stored.
const tokens = new Map< number, { token: string; expires: number } >();

/**
 * Get the token the agent endpoint authenticates with. A token from WordPress.com names the user
 * only: the site goes in the message context, because a token for a site the user isn't a member of
 * is refused. A token from Jetpack also names its site, which the user is on.
 */
export const getAgentToken = async ( userId: number ): Promise< string | null > => {
	const cached = tokens.get( userId );
	if ( cached && cached.expires > Date.now() ) {
		return cached.token;
	}

	try {
		// Jetpack only gives a token to connected users who can edit posts. Others use `/odie/chat`.
		const { token } = canAccessWpcomApis()
			? await wpcomRequest< { token?: string } >( {
					method: 'POST',
					path: '/ai/jwt',
					apiNamespace: 'wpcom/v2',
					body: {},
				} )
			: await apiFetch< { token?: string } >( {
					method: 'POST',
					path: '/jetpack/v4/jetpack-ai-jwt',
				} );
		if ( ! token ) {
			return null;
		}
		tokens.set( userId, { token, expires: Date.now() + TOKEN_LIFETIME_MS } );
		return token;
	} catch {
		return null;
	}
};

export const clearAgentTokens = () => tokens.clear();

/**
 * Whether a chat can go through the agent endpoint. The others stay on `/odie/chat`:
 * - logged-out chats on sites without direct access to the WordPress.com API, which go through the
 *   Help Center proxy;
 * - chats linked to an external chat, which the agent endpoint has no equivalent for;
 * - existing chats without a known session, which the agent endpoint would replace with a new chat.
 */
export const canUseAgent = ( {
	isEnabled,
	isLoggedOutSession,
	botSlug,
	odieId,
	chat,
	hasExternalChat,
}: {
	isEnabled: boolean;
	isLoggedOutSession: boolean;
	botSlug: string;
	odieId: string | null | undefined;
	chat: Pick< Chat, 'odieId' | 'sessionId' >;
	hasExternalChat: boolean;
} ) =>
	isEnabled &&
	( canAccessWpcomApis() || ! isLoggedOutSession ) &&
	! hasExternalChat &&
	botSlug.includes( '-workflow-' ) &&
	( ! odieId || ( String( chat.odieId ) === String( odieId ) && !! chat.sessionId ) );

const getMessageContext = ( message: AgentMessage | undefined ): Context =>
	Object.assign(
		{ site_id: null },
		...( message?.parts ?? [] ).map( ( part ) => ( part.type === 'data' ? part.data : {} ) )
	);

type SendAgentMessageParams = {
	/** Null for a logged-out chat, which must not be tied to a user. */
	token: string | null;
	botSlug: string;
	text: string;
	files?: AgentFile[];
	odieId?: number | null;
	sessionId?: string | null;
	version?: string | null;
	context: Record< string, unknown >;
	signal?: AbortSignal;
	/** Called with all the text received so far, at most every `TEXT_UPDATE_INTERVAL_MS`. */
	onText: ( text: string ) => void;
};

/**
 * Send a message to the agent endpoint, streaming the reply. Resolves to what `/odie/chat` returns,
 * so a reply is handled the same way whichever endpoint it came from.
 */
export const sendAgentMessage = async ( {
	token,
	botSlug,
	text,
	files = [],
	odieId,
	sessionId,
	version,
	context,
	signal,
	onText,
}: SendAgentMessageParams ): Promise< ReturnedChat > => {
	const { createClient, createTextMessage } = await loadAgentClient();
	const client = createClient( {
		agentId: botSlug,
		agentUrl: `${ API_URL }/ai/agent`,
		...( token && { authProvider: async () => ( { Authorization: `Bearer ${ token }` } ) } ),
		credentials: 'omit',
		contextProvider: {
			getClientContext: () => ( {
				...context,
				// Other clients use the same bots, so this tells their chats apart in analytics.
				surface: 'help-center',
				...( version && { constructorArguments: { version } } ),
			} ),
		},
		enableStreaming: true,
	} );

	const message = createTextMessage( text );
	message.parts.push( ...files.map( ( file ): FilePart => ( { type: 'file', file } ) ) );

	let reply: TaskUpdate | undefined;
	let replySessionId = sessionId;
	let replyChatId = odieId;
	let latestText = '';
	let textTimer: ReturnType< typeof setTimeout > | undefined;

	try {
		// The server keeps the history, so only the new message is sent.
		for await ( const update of client.sendMessageStream( {
			message,
			sessionId: sessionId ?? undefined,
			withHistory: false,
			abortSignal: signal,
		} ) ) {
			replySessionId = update.sessionId ?? replySessionId;
			replyChatId = update.chatId ?? replyChatId;
			if ( update.final ) {
				reply = update;
			} else if ( update.kind === 'delta' && update.text ) {
				latestText = update.text;
				textTimer ??= setTimeout( () => {
					textTimer = undefined;
					onText( latestText );
				}, TEXT_UPDATE_INTERVAL_MS );
			}
		}
	} finally {
		// Text shown after the stream ends would replace the finished reply.
		clearTimeout( textTimer );
	}

	if ( reply?.status.state !== 'completed' ) {
		throw new Error(
			`The agent did not complete its reply: ${ reply?.status.state ?? 'no reply' }`
		);
	}

	// The requests below can take a while, so don't leave a streamed reply without its end. Replies
	// that don't stream, such as a handover to a person, only show once they are handled.
	if ( latestText ) {
		onText( reply.text );
	}

	// Support interactions are keyed by the chat ID. Servers that don't return it yet need a lookup,
	// which takes a user and direct access to the WordPress.com API, because the Help Center proxy
	// only takes chat IDs. The reply already arrived, so show it even when the lookup fails. The next
	// message tries again.
	const chatId =
		replyChatId ??
		( token && replySessionId && canAccessWpcomApis()
			? await fetchOdieChat( { botSlug, chatId: replySessionId, version } ).then(
					( chat ) => chat.odieId ?? null,
					() => null
				)
			: null );

	return {
		chat_id: chatId,
		session_id: replySessionId ?? '',
		experiment_name: undefined,
		messages: [
			{
				// The agent endpoint names a stored message by its row ID, which feedback needs.
				message_id: Number( reply.status.message?.messageId ) || undefined,
				content: reply.text,
				role: 'bot',
				type: 'message',
				context: getMessageContext( reply.status.message ),
			},
		],
	};
};

/**
 * Upload files for one message. They share one upload token.
 */
export const uploadAgentFiles = async ( files: File[] ): Promise< AgentFile[] > => {
	const { token, collection_id: collectionId } = await wpcomRequest< {
		token: string;
		collection_id: string;
	} >( {
		method: 'POST',
		path: '/ai/chat-attachments/upload-token',
		apiNamespace: 'wpcom/v2',
		body: {},
	} );

	return Promise.all(
		files.map( async ( file ) => {
			const body = new FormData();
			body.append( 'file', file );
			const response = await fetch( `${ API_URL }/ai/asset/upload`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${ token }` },
				credentials: 'omit',
				body,
			} );
			if ( ! response.ok ) {
				throw new Error( `File upload failed: ${ response.status }` );
			}
			const { filename } = ( await response.json() ) as { filename: string };
			return { name: file.name, mimeType: file.type, uri: `${ collectionId }/${ filename }` };
		} )
	);
};
