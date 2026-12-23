import { generateMessageId, isA2uiDataPart, restoreA2uiDataPart } from '../client/utils/core';
import { logger } from '../client/utils/logger';
import { DEFAULT_API_BASE_URL, loadChatFromServer, type OdieServiceConfig } from './odieService';
import type { PaginationMeta } from './serverTypes';
import type {
	A2uiDataPart,
	AuthProvider,
	ContentType,
	DataPart,
	FilePart,
	Message,
	TextPart,
} from '../client/types/index';

const STORAGE_KEY = 'a8c_agenttic_conversation_history';

/**
 * Configuration for conversation storage
 */
export interface ConversationStorageConfig {
	odieBotId?: string; // Odie bot ID for server-based storage (e.g., 'wpcom-agent-wp_orchestrator'). When set, enables server storage.
	authProvider?: AuthProvider;
}

/**
 * Result from loading conversation with pagination info
 */
export interface ConversationLoadResult {
	messages: Message[];
	pagination?: PaginationMeta;
}

/**
 * Simplified stored message format for efficient serialization
 */
interface StoredMessage {
	/** Restored as is, so a message keeps its ID. Older entries have none. */
	messageId?: string;
	role: 'user' | 'agent';
	content: string;
	contentType?: ContentType;
	timestamp: number;
	archived?: boolean;
	files?: Array< {
		name: string;
		mimeType?: string;
		uri?: string;
	} >;
	toolCalls?: Array< {
		toolCallId: string;
		toolId: string;
		arguments: Record< string, unknown >;
	} >;
	toolResults?: Array< {
		toolCallId: string;
		result: any;
		error?: string;
	} >;
	/**
	 * Agent metadata data part (flags/sources), e.g. forward_to_human_support.
	 * Stored separately from tool calls so it survives sessionStorage round-trip.
	 */
	agentMessageData?: {
		flags?: Record< string, unknown >;
		sources?: unknown;
	};
	/** Where the prompt came from (see `SubmitOptions.promptSource`), kept as message metadata. */
	promptSource?: string;
	promptSourceId?: string;
	/** An interactive UI surface, as A2UI's A2A data part. */
	a2ui?: A2uiDataPart;
}

/**
 * Stored conversation format
 */
interface StoredConversation {
	storageKey: string;
	messages: StoredMessage[];
	lastUpdated: number;
}

/**
 * Extract only essential content from a Message for storage
 * @param message - The Message to extract content from
 */
function extractStorableContent( message: Message ): StoredMessage {
	const textPartsWithMeta = message.parts.filter(
		( part ): part is TextPart => part.kind === 'text'
	);

	const textParts = textPartsWithMeta.map( ( part ) => part.text ).join( '\n' );

	const contentType = textPartsWithMeta.some( ( part ) => part.metadata?.contentType === 'context' )
		? 'context'
		: undefined;

	// Extract tool calls
	const toolCalls = message.parts
		.filter(
			( part ): part is DataPart =>
				part.kind === 'data' && 'toolCallId' in part.data && 'arguments' in part.data
		)
		.map( ( part ) => ( {
			toolCallId: part.data.toolCallId as string,
			toolId: part.data.toolId as string,
			arguments: part.data.arguments as Record< string, unknown >,
		} ) );

	// Extract tool results
	const toolResults = message.parts
		.filter(
			( part ): part is DataPart =>
				part.kind === 'data' && 'toolCallId' in part.data && 'result' in part.data
		)
		.map( ( part ) => ( {
			toolCallId: part.data.toolCallId as string,
			result: part.data.result,
			error: part.data.error as string | undefined,
		} ) );

	// Extract file parts (images, etc.)
	const files = message.parts
		.filter( ( part ): part is FilePart => part.kind === 'file' )
		.map( ( part ) => ( {
			name: part.file.name,
			mimeType: part.file.mimeType,
			uri: part.file.uri,
		} ) );

	// Preserve agent UI data parts (forward_to_human_support, sources) — not tool payloads
	let agentMessageData: StoredMessage[ 'agentMessageData' ];
	for ( const part of message.parts ) {
		if ( part.kind !== 'data' || ! part.data || typeof part.data !== 'object' ) {
			continue;
		}
		if ( 'toolCallId' in part.data ) {
			continue;
		}
		const data = part.data as Record< string, unknown >;
		const flags = data.flags;
		if (
			flags &&
			typeof flags === 'object' &&
			flags !== null &&
			'forward_to_human_support' in flags
		) {
			agentMessageData = {
				flags: flags as Record< string, unknown >,
				...( 'sources' in data && { sources: data.sources } ),
			};
			break;
		}
	}

	// The prompt source: a live message keeps it as metadata, one restored from
	// the server as a `data` part. Either way it is kept, so a conversation
	// restored from storage still says which messages came from where.
	let promptSource: string | undefined;
	let promptSourceId: string | undefined;
	const metadataPromptSource = message.metadata?.promptSource;
	if ( typeof metadataPromptSource === 'string' && metadataPromptSource !== '' ) {
		promptSource = metadataPromptSource;
		const metadataPromptSourceId = message.metadata?.promptSourceId;
		if ( typeof metadataPromptSourceId === 'string' && metadataPromptSourceId !== '' ) {
			promptSourceId = metadataPromptSourceId;
		}
	} else {
		for ( const part of message.parts ) {
			if ( part.kind !== 'data' || ! part.data || typeof part.data !== 'object' ) {
				continue;
			}
			const data = part.data as Record< string, unknown >;
			if ( typeof data.promptSource === 'string' && data.promptSource !== '' ) {
				promptSource = data.promptSource;
				if ( typeof data.promptSourceId === 'string' && data.promptSourceId !== '' ) {
					promptSourceId = data.promptSourceId;
				}
				break;
			}
		}
	}

	const a2ui = message.parts.find( isA2uiDataPart );

	// Determine the role - if this message contains tool interactions, store as "agent"
	// regardless of the original message role
	const hasToolInteractions = toolCalls.length > 0 || toolResults.length > 0;
	const storageRole = hasToolInteractions ? 'agent' : message.role;

	// Extract timestamp from message metadata or use current time as fallback
	const timestamp = ( message.metadata?.timestamp as number ) ?? Date.now();

	// Extract archived flag from message metadata
	const archived = ( message.metadata?.archived as boolean ) ?? undefined;

	return {
		messageId: message.messageId,
		role: storageRole,
		content: textParts || '(No text content)',
		timestamp,
		...( archived !== undefined && { archived } ),
		...( contentType && { contentType } ),
		...( files.length > 0 && { files } ),
		...( toolCalls.length > 0 && { toolCalls } ),
		...( toolResults.length > 0 && { toolResults } ),
		...( agentMessageData && { agentMessageData } ),
		...( promptSource && { promptSource } ),
		...( promptSourceId && { promptSourceId } ),
		...( a2ui && { a2ui } ),
	};
}

/**
 * Convert stored message back to Message format
 * @param stored - The StoredMessage to restore
 */
function restoreMessage( stored: StoredMessage ): Message {
	const parts: Message[ 'parts' ] = [];

	// Add text part with content type in metadata
	if ( stored.content && stored.content !== '(No text content)' ) {
		parts.push( {
			kind: 'text',
			text: stored.content,
			...( stored.contentType && {
				metadata: {
					contentType: stored.contentType,
				},
			} ),
		} );
	}

	// Add file parts (images, etc.)
	if ( stored.files ) {
		for ( const file of stored.files ) {
			parts.push( {
				kind: 'file',
				file: {
					name: file.name,
					mimeType: file.mimeType,
					uri: file.uri,
				},
			} );
		}
	}

	// Add the interactive UI surface
	const a2ui = restoreA2uiDataPart( stored.a2ui );
	if ( a2ui ) {
		parts.push( a2ui );
	}

	// Add tool call parts
	if ( stored.toolCalls ) {
		for ( const toolCall of stored.toolCalls ) {
			parts.push( {
				kind: 'data',
				data: {
					toolCallId: toolCall.toolCallId,
					toolId: toolCall.toolId,
					arguments: toolCall.arguments,
				},
			} );
		}
	}

	// Add tool result parts
	if ( stored.toolResults ) {
		for ( const toolResult of stored.toolResults ) {
			parts.push( {
				kind: 'data',
				data: {
					toolCallId: toolResult.toolCallId,
					result: toolResult.result,
					...( toolResult.error && { error: toolResult.error } ),
				},
			} );
		}
	}

	// Restore agent metadata data part (e.g. forward_to_human_support)
	if ( stored.agentMessageData ) {
		const data: Record< string, unknown > = {};
		if ( stored.agentMessageData.flags !== undefined ) {
			data.flags = stored.agentMessageData.flags;
		}
		if ( 'sources' in stored.agentMessageData ) {
			data.sources = stored.agentMessageData.sources ?? null;
		}
		if ( Object.keys( data ).length > 0 ) {
			parts.push( { kind: 'data', data } );
		}
	}

	return {
		role: stored.role,
		kind: 'message',
		parts,
		messageId: stored.messageId ?? generateMessageId(),
		metadata: {
			timestamp: stored.timestamp,
			// only store archived if it was already present.
			...( stored.archived !== undefined && {
				archived: stored.archived,
			} ),
			// As metadata, the live representation: the UI surfaces it as a `data` part.
			...( stored.promptSource && { promptSource: stored.promptSource } ),
			...( stored.promptSourceId && { promptSourceId: stored.promptSourceId } ),
		},
	};
}

// Module-level cache for conversation storage
const conversationCache = new Map< string, Message[] >();
const maxCacheSize = 50; // Limit number of cached conversations

/**
 * Store conversation messages for a session
 * @param sessionId              - The session ID to store messages for
 * @param messages               - The array of messages to store
 * @param conversationStorageKey - Optional custom storage key, defaults to sessionId
 */
export async function storeConversation(
	sessionId: string,
	messages: Message[],
	conversationStorageKey?: string
): Promise< void > {
	// Determine effective storage key
	const currentStorageKey = conversationStorageKey || sessionId;

	// Update in-memory cache
	conversationCache.set( currentStorageKey, [ ...messages ] );

	// Maintain cache size limit
	if ( conversationCache.size > maxCacheSize ) {
		const firstKey = conversationCache.keys().next().value;
		if ( firstKey ) {
			conversationCache.delete( firstKey );
		}
	}

	if ( typeof sessionStorage === 'undefined' ) {
		// Handle case where sessionStorage is not available
		return;
	}

	try {
		// Serialize and store in sessionStorage
		const stored: StoredConversation = {
			storageKey: currentStorageKey,
			messages: messages.map( extractStorableContent ),
			lastUpdated: Date.now(),
		};

		sessionStorage.setItem( `${ STORAGE_KEY }_${ currentStorageKey }`, JSON.stringify( stored ) );
	} catch ( error ) {
		// Handle sessionStorage quota exceeded or other errors
		logger(
			'Failed to store conversation in sessionStorage for key %s: %O',
			currentStorageKey,
			error
		);
	}
}

/**
 * Load conversation messages for a session
 * @param sessionId              - The session ID to load messages for
 * @param conversationStorageKey - Optional custom storage key, defaults to sessionId
 * @param config                 - Optional storage configuration for server-based loading
 */
export async function loadConversation(
	sessionId: string,
	conversationStorageKey?: string,
	config?: ConversationStorageConfig
): Promise< ConversationLoadResult > {
	// Branch: Server storage mode (enabled when odieBotId is provided)
	if ( config?.odieBotId ) {
		return loadConversationFromServer( sessionId, config );
	}

	// Branch: Local sessionStorage mode (default)
	return loadConversationFromSessionStorage( sessionId, conversationStorageKey );
}

/**
 * Load conversation from server
 * @param sessionId - The session/chat ID to load
 * @param config    - Server storage configuration
 */
async function loadConversationFromServer(
	sessionId: string,
	config: ConversationStorageConfig
): Promise< ConversationLoadResult > {
	const { odieBotId, authProvider } = config;

	if ( ! odieBotId ) {
		throw new Error( 'odieBotId is required for server storage' );
	}

	// Always use WordPress.com public API for Odie conversations
	const apiBaseUrl = DEFAULT_API_BASE_URL;

	try {
		const serviceConfig: OdieServiceConfig = {
			botId: odieBotId,
			apiBaseUrl,
			authProvider,
		};

		// Load first page of messages from server
		const result = await loadChatFromServer( sessionId, serviceConfig, 1, 50 );

		logger(
			'Loaded conversation from server: %s (%d messages, page %d/%d)',
			sessionId,
			result.messages.length,
			result.pagination.currentPage,
			result.pagination.totalPages
		);

		return {
			messages: result.messages,
			pagination: result.pagination,
		};
	} catch ( error ) {
		logger( 'Failed to load conversation from server: %O', error );
		throw error;
	}
}

/**
 * Load conversation from sessionStorage (default behavior)
 * @param sessionId              - The session ID to load messages for
 * @param conversationStorageKey - Optional custom storage key, defaults to sessionId
 */
async function loadConversationFromSessionStorage(
	sessionId: string,
	conversationStorageKey?: string
): Promise< ConversationLoadResult > {
	// Determine effective storage key
	const currentStorageKey = conversationStorageKey || sessionId;

	// Check in-memory cache first
	if ( conversationCache.has( currentStorageKey ) ) {
		return {
			messages: [ ...conversationCache.get( currentStorageKey )! ],
		};
	}

	// Fallback to sessionStorage
	if ( typeof sessionStorage === 'undefined' ) {
		// Handle case where sessionStorage is not available
		return { messages: [] };
	}

	try {
		const stored = sessionStorage.getItem( `${ STORAGE_KEY }_${ currentStorageKey }` );
		if ( stored ) {
			const conversation: StoredConversation = JSON.parse( stored );
			const messages = conversation.messages.map( restoreMessage );

			// Cache for future access
			conversationCache.set( currentStorageKey, messages );

			return { messages: [ ...messages ] };
		}
	} catch ( error ) {
		logger(
			'Failed to load conversation from sessionStorage for key %s: %O',
			currentStorageKey,
			error
		);
	}

	return { messages: [] };
}

/**
 * Load more messages from server (pagination support)
 * Only works with server storage mode
 *
 * Note: The caller should check pagination.hasMore from the previous load
 * before calling this function to avoid unnecessary API calls.
 * @param sessionId - The session/chat ID to load
 * @param page      - Page number to load (should be validated by caller against pagination data)
 * @param config    - Server storage configuration
 * @example
 * const { messages, pagination } = await loadConversation(sessionId, undefined, config);
 * if (pagination?.hasMore) {
 *   const moreMessages = await loadMoreMessages(sessionId, pagination.currentPage + 1, config);
 * }
 */
export async function loadMoreMessages(
	sessionId: string,
	page: number,
	config: ConversationStorageConfig
): Promise< ConversationLoadResult > {
	if ( ! config?.odieBotId ) {
		throw new Error(
			'loadMoreMessages only works with server storage enabled (odieBotId required)'
		);
	}

	const { odieBotId, authProvider } = config;

	// Always use WordPress.com public API for Odie conversations
	const apiBaseUrl = DEFAULT_API_BASE_URL;

	try {
		const serviceConfig: OdieServiceConfig = {
			botId: odieBotId,
			apiBaseUrl,
			authProvider,
		};

		// Load specific page from server
		const result = await loadChatFromServer( sessionId, serviceConfig, page, 50 );

		logger(
			'Loaded more messages from server: %s (page %d, %d messages)',
			sessionId,
			page,
			result.messages.length
		);

		return {
			messages: result.messages,
			pagination: result.pagination,
		};
	} catch ( error ) {
		logger( 'Failed to load more messages from server: %O', error );
		throw error;
	}
}

/**
 * Clear conversation for a session
 * @param sessionId              - The session ID to clear
 * @param conversationStorageKey - Optional custom storage key, defaults to sessionId
 */
export async function clearConversation(
	sessionId: string,
	conversationStorageKey?: string
): Promise< void > {
	// Determine effective storage key
	const currentStorageKey = conversationStorageKey || sessionId;

	conversationCache.delete( currentStorageKey );

	if ( typeof sessionStorage === 'undefined' ) {
		// Handle case where sessionStorage is not available
		return;
	}

	try {
		sessionStorage.removeItem( `${ STORAGE_KEY }_${ currentStorageKey }` );
	} catch ( error ) {
		logger(
			'Failed to clear conversation from sessionStorage for key %s: %O',
			currentStorageKey,
			error
		);
	}
}

/**
 * Clear all stored conversations
 */
export async function clearAllConversations(): Promise< void > {
	conversationCache.clear();

	if ( typeof sessionStorage === 'undefined' ) {
		// Handle case where sessionStorage is not available
		return;
	}

	try {
		// Remove all agenttic conversation keys from sessionStorage
		const keysToRemove: string[] = [];
		for ( let i = 0; i < sessionStorage.length; i++ ) {
			const key = sessionStorage.key( i );
			if ( key && key.startsWith( STORAGE_KEY ) ) {
				keysToRemove.push( key );
			}
		}

		for ( const key of keysToRemove ) {
			sessionStorage.removeItem( key );
		}
	} catch ( error ) {
		logger( 'Failed to clear all conversations from sessionStorage: %O', error );
	}
}

/**
 * Get list of stored conversation session IDs
 */
export async function getStoredSessionIds(): Promise< string[] > {
	const sessionIds: string[] = [];

	// From cache
	sessionIds.push( ...conversationCache.keys() );

	// From sessionStorage
	if ( typeof sessionStorage === 'undefined' ) {
		// Handle case where sessionStorage is not available
		return sessionIds;
	}

	try {
		for ( let i = 0; i < sessionStorage.length; i++ ) {
			const key = sessionStorage.key( i );
			if ( key && key.startsWith( STORAGE_KEY ) ) {
				const sessionId = key.replace( `${ STORAGE_KEY }_`, '' );
				if ( ! sessionIds.includes( sessionId ) ) {
					sessionIds.push( sessionId );
				}
			}
		}
	} catch ( error ) {
		logger( 'Failed to enumerate sessionStorage keys: %O', error );
	}

	return sessionIds;
}
