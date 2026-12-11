import type {
	A2uiDataPart,
	Ability,
	AbilityDataPart,
	ClientContext,
	ContextDataPart,
	FilePart,
	JsonRpcId,
	Message,
	MessageSendParams,
	ProgressDataPart,
	SendMessageRequest,
	TextPart,
	Tool,
	ToolCallDataPart,
	ToolDataPart,
	ToolResultDataPart,
} from '../types/index';

/**
 * Generate a random 8-character alphanumeric string for IDs
 */
export function generateRandomId(): string {
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let result = '';
	for ( let i = 0; i < 8; i++ ) {
		// eslint-disable-next-line no-restricted-syntax
		result += chars.charAt( Math.floor( Math.random() * chars.length ) );
	}
	return result;
}

/**
 * Generate a unique message ID
 */
export function generateMessageId(): string {
	return generateRandomId();
}

/**
 * Creates a unique request ID for requests
 */
export function createRequestId(): JsonRpcId {
	return `req-${ generateRandomId() }`;
}

/**
 * Creates a unique task ID for tasks
 */
export function createTaskId(): string {
	return `task-${ generateRandomId() }`;
}

/**
 * Creates an A2A context ID for a new conversation: a version 4 UUID, which the
 * agent endpoint keeps as the conversation's session. `crypto.randomUUID` needs
 * a secure context, so a plain-HTTP page builds the UUID from random bytes.
 */
export function createContextId(): string {
	if ( typeof globalThis.crypto?.randomUUID === 'function' ) {
		return globalThis.crypto.randomUUID();
	}
	const bytes = new Uint8Array( 16 );
	if ( typeof globalThis.crypto?.getRandomValues === 'function' ) {
		globalThis.crypto.getRandomValues( bytes );
	} else {
		bytes.forEach( ( _, index ) => ( bytes[ index ] = Math.floor( Math.random() * 256 ) ) );
	}
	bytes[ 6 ] = ( bytes[ 6 ] & 0x0f ) | 0x40;
	bytes[ 8 ] = ( bytes[ 8 ] & 0x3f ) | 0x80;
	const hex = Array.from( bytes, ( byte ) => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
	return `${ hex.slice( 0, 8 ) }-${ hex.slice( 8, 12 ) }-${ hex.slice( 12, 16 ) }-${ hex.slice( 16, 20 ) }-${ hex.slice( 20 ) }`;
}

/**
 * Create a simple text part for a message
 * @param text     The text content
 * @param metadata Optional metadata for the text part
 */
export function createTextPart( text: string, metadata?: Record< string, unknown > ): TextPart {
	return {
		kind: 'text',
		text,
		...( metadata && { metadata } ),
	};
}

/**
 * Create a message/send or message/stream request payload
 * @param params
 * @param method
 */
export function createSendMessageRequest(
	params: MessageSendParams,
	method: string = 'message/send'
): SendMessageRequest {
	return {
		jsonrpc: '2.0',
		id: createRequestId(),
		method,
		params,
	};
}

/**
 * Extract text content from a message
 * @param message
 */
export function extractTextFromMessage( message: Message ): string {
	if ( ! message || ! message.parts || ! Array.isArray( message.parts ) ) {
		return '';
	}

	return message.parts
		.filter( ( part ): part is TextPart => part.kind === 'text' )
		.map( ( part ) => part.text )
		.join( ' ' );
}

/**
 * Extracted progress data from a message's progress parts
 */
export interface ExtractedProgress {
	summary: string;
	phase?: string;
}

/**
 * Extract progress message from a message's parts
 * Returns the summary from the first progress part found
 * @param message
 */
export function extractProgressFromMessage( message: Message ): string | undefined {
	return extractProgressDataFromMessage( message )?.summary;
}

/**
 * Extract progress data from a message's parts
 * Returns the summary and phase from the first progress part found
 * @param message
 */
export function extractProgressDataFromMessage( message: Message ): ExtractedProgress | undefined {
	if ( ! message || ! message.parts || ! Array.isArray( message.parts ) ) {
		return undefined;
	}

	// Progress parts are data parts with a summary, typed `progress` by the endpoint
	const progressPart = message.parts.find(
		( part ) =>
			part.kind === 'data' &&
			!! part.data &&
			! Array.isArray( part.data ) &&
			typeof ( part.data as Record< string, unknown > ).summary === 'string'
	) as ProgressDataPart | undefined;

	if ( ! progressPart ) {
		return undefined;
	}

	return {
		summary: progressPart.data.summary,
		phase: progressPart.data.phase,
	};
}

/**
 * Create a ToolDataPart from a Tool
 * @param tool
 */
export function createToolDataPart( tool: Tool ): ToolDataPart {
	return {
		kind: 'data',
		data: {
			toolId: tool.id,
			toolName: tool.name,
			description: tool.description,
			inputSchema: tool.input_schema,
		},
		metadata: {},
	};
}

/**
 * Create an AbilityDataPart from an Ability
 * @param ability - The WordPress Ability to convert to a data part
 */
export function createAbilityDataPart( ability: Ability ): AbilityDataPart {
	return {
		kind: 'data',
		data: {
			name: ability.name,
			label: ability.label,
			description: ability.description,
			category: ability.category,
			input_schema: ability.input_schema,
			output_schema: ability.output_schema,
			meta: ability.meta,
		},
		metadata: {},
	};
}

/**
 * Extract tool calls from a message
 * @param message
 */
export function extractToolCallsFromMessage( message: Message ): ToolCallDataPart[] {
	if ( ! message || ! message.parts || ! Array.isArray( message.parts ) ) {
		return [];
	}

	return message.parts.filter(
		( part ): part is ToolCallDataPart =>
			part.kind === 'data' &&
			'toolCallId' in part.data &&
			'toolId' in part.data &&
			'arguments' in part.data
	);
}

/**
 * Create a tool result data part
 * @param toolCallId
 * @param toolId
 * @param result
 * @param error
 * @param fileParts  Files (typically images) produced by the tool. Emitted as
 *                   `__file_parts` alongside `result`; omitted when empty so
 *                   file-less results keep their existing payload shape.
 */
export function createToolResultDataPart(
	toolCallId: string,
	toolId: string,
	result?: unknown,
	error?: string,
	fileParts?: FilePart[]
): ToolResultDataPart {
	return {
		kind: 'data',
		data: {
			toolCallId,
			toolId,
			result,
			...( fileParts?.length ? { __file_parts: fileParts } : {} ),
		},
		metadata: error ? { error } : undefined,
	};
}

/**
 * Create a context data part from client context
 * @param clientContext
 */
export function createContextDataPart( clientContext: ClientContext ): ContextDataPart {
	return {
		kind: 'data',
		data: {
			clientContext,
		},
		metadata: {},
	};
}

/**
 * Create a simple text message with user role
 * @param text     The text content
 * @param metadata Optional metadata. contentType is stored in TextPart.metadata, all other fields in Message.metadata
 */
export function createTextMessage( text: string, metadata?: Record< string, unknown > ): Message {
	const { contentType, ...messageMetadata } = metadata || {};
	const partMetadata = contentType ? { contentType } : undefined;

	return {
		role: 'user',
		parts: [ createTextPart( text, partMetadata ) ],
		kind: 'message',
		messageId: generateMessageId(),
		metadata: {
			timestamp: Date.now(),
			...messageMetadata,
		},
	};
}

/**
 * Create a simple text message with agent role
 * @param text
 */
export function createAgentTextMessage( text: string ): Message {
	return {
		role: 'agent',
		parts: [ createTextPart( text ) ],
		kind: 'message',
		messageId: generateMessageId(),
		metadata: {
			timestamp: Date.now(),
		},
	};
}

/**
 * Whether a part is an interactive UI surface: A2UI's A2A data part, named by its MIME type.
 * @param part The part, which may come from storage or the server.
 */
export function isA2uiDataPart( part: unknown ): part is A2uiDataPart {
	const candidate = part as Partial< A2uiDataPart > | null | undefined;

	return (
		candidate?.kind === 'data' &&
		Array.isArray( candidate.data ) &&
		candidate.metadata?.mimeType === 'application/a2ui+json'
	);
}

/**
 * Read an interactive UI surface kept in storage. Surfaces stored before the
 * A2A 0.3 move name their part `type` rather than `kind`.
 * @param part The stored part.
 * @returns The surface as a part, or undefined when the value is not one.
 */
export function restoreA2uiDataPart( part: unknown ): A2uiDataPart | undefined {
	if ( isA2uiDataPart( part ) ) {
		return part;
	}
	const legacy = part as { type?: unknown } | null | undefined;
	if ( legacy?.type !== 'data' ) {
		return undefined;
	}
	const { type, ...rest } = legacy as Record< string, unknown >;
	const candidate = { ...rest, kind: 'data' };
	return isA2uiDataPart( candidate ) ? candidate : undefined;
}

/**
 * Process tool execution result to extract result and returnToAgent flag
 * @param executionResult
 */
export function processToolExecutionResult( executionResult: any ): {
	result: any;
	returnToAgent: boolean;
	agentMessage?: string;
	fileParts?: FilePart[];
} {
	// Check if result is a ToolExecutionResult object
	if ( executionResult && typeof executionResult === 'object' && 'result' in executionResult ) {
		// `__file_parts` is the canonical key (it matches the wire), but accept
		// a camelCased `fileParts` too: an untyped tool returning the wrong
		// spelling would otherwise drop its images behind a success-shaped
		// result, which is the exact silent failure this feature exists to fix.
		const fileParts = executionResult.__file_parts ?? executionResult.fileParts;

		return {
			result: executionResult.result,
			returnToAgent: executionResult.returnToAgent !== false, // Default to true
			agentMessage: executionResult.agentMessage, // Pass through agentMessage if present
			fileParts: Array.isArray( fileParts ) ? fileParts : undefined,
		};
	}

	// Legacy direct result format
	return {
		result: executionResult,
		returnToAgent: true,
	};
}

/**
 * Create a tool result message from tool result data parts
 * @param toolResults
 * @param historyDataParts
 */
export function createToolResultMessage(
	toolResults: ToolResultDataPart[],
	historyDataParts: any[] = []
): Message {
	return {
		role: 'user',
		kind: 'message',
		parts: [ ...historyDataParts, ...toolResults ],
		messageId: generateMessageId(),
		metadata: {
			timestamp: Date.now(),
		},
	};
}

/**
 * Create an AbortController for canceling requests
 * Utility function for consumers who want to abort requests
 */
export function createAbortController(): AbortController {
	return new AbortController();
}
