import { createContextId, createSendMessageRequest } from '../core';
import { formatObject, logger } from '../logger';
import {
	createTimeoutHandler,
	handleRequestError,
	validateHttpResponse,
	validateJsonRpcResponse,
	validateStreamingResponse,
} from './errors';
import { enhanceMessage } from './messages';
import { parseSSEStream } from './streaming';
import type {
	AuthProvider,
	JsonRpcResponse,
	Message,
	MessageSendParams,
	Part,
	SendMessageParams,
	Task,
	TaskUpdate,
} from '../../types/index';

/**
 * Configuration for making requests
 */
export interface RequestConfig {
	agentId: string;
	agentUrl: string;
	authProvider?: AuthProvider;
	timeout: number;
	proxy?: string;
	credentials?: RequestCredentials;
}

/**
 * Construct the full agent URL from base URL and agent ID
 * @param agentUrl - Base agent URL (required)
 * @param agentId  - Agent ID to append to the URL
 * @returns Full agent URL
 */
function constructAgentUrl( agentUrl: string, agentId: string ): string {
	return `${ agentUrl }/${ agentId }`;
}

/**
 * Options for request execution
 */
export interface RequestOptions {
	isStreaming?: boolean; // Use message/stream endpoint for SSE
	enableTokenStreaming?: boolean; // Yield streamed text and tool calls from `artifact-update` events (requires isStreaming)
	streamingTimeout?: number;
	abortSignal?: AbortSignal; // Optional external abort signal
}

/**
 * Log request details if verbose logging is enabled
 * @param method  - HTTP method
 * @param url     - Request URL
 * @param headers - Request headers
 * @param body    - Request body
 */
function logRequest( method: string, url: string, headers: Record< string, string >, body?: any ) {
	logger( 'Request: %s %s', method, url );
	logger( 'Headers: %o', headers );
	if ( body ) {
		logger( 'Body: %s', formatObject( body ) );
	}
}

/**
 * Get headers for requests
 * @param authProvider - Optional auth provider
 * @param isStreaming  - Whether this is a streaming request
 * @returns Promise resolving to headers object
 */
async function getHeaders(
	authProvider?: AuthProvider,
	isStreaming: boolean = false
): Promise< Record< string, string > > {
	const baseHeaders: Record< string, string > = {
		'Content-Type': 'application/json',
	};

	if ( isStreaming ) {
		baseHeaders.Accept = 'text/event-stream';
	}

	if ( authProvider ) {
		const authHeaders = await authProvider();
		return { ...baseHeaders, ...authHeaders };
	}

	return baseHeaders;
}

/**
 * Combine two abort signals into one.
 * @param signal1 - First abort signal
 * @param signal2 - Second abort signal (optional)
 * @returns Combined abort signal
 */
function combineSignals( signal1: AbortSignal, signal2?: AbortSignal ): AbortSignal {
	if ( ! signal2 ) {
		return signal1;
	}

	const controller = new AbortController();

	// Abort if either signal aborts
	const handleAbort = ( signal: AbortSignal ) => {
		if ( ! controller.signal.aborted ) {
			controller.abort( signal.reason );
		}
	};

	if ( signal1.aborted ) {
		controller.abort( signal1.reason );
	} else {
		signal1.addEventListener( 'abort', () => handleAbort( signal1 ), {
			once: true,
		} );
	}

	if ( signal2.aborted ) {
		controller.abort( signal2.reason );
	} else {
		signal2.addEventListener( 'abort', () => handleAbort( signal2 ), {
			once: true,
		} );
	}

	return controller.signal;
}

/**
 * Create fetch options for browser requests
 * @param headers     - Request headers
 * @param body        - Request body
 * @param signal      - Abort signal
 * @param credentials - Optional fetch credentials mode
 * @returns Basic fetch options
 */
function createFetchOptions(
	headers: Record< string, string >,
	body: string,
	signal: AbortSignal,
	credentials?: RequestCredentials
): RequestInit {
	const options: RequestInit = {
		method: 'POST',
		headers,
		body,
		signal,
	};
	if ( credentials !== undefined ) {
		options.credentials = credentials;
	}
	return options;
}

const DATA_URI_PATTERN = /^data:([^;,]+)?((?:;[^;,]+)*?);base64,([\s\S]*)$/;

/**
 * Send inline files as A2A `file.bytes`. Files the client holds as base64 data URIs are split
 * into their MIME type and bytes; any other URI is sent as is.
 * @param part - The part to send
 * @returns The part in its wire form
 */
function toWirePart( part: Part ): Part {
	if ( part.kind !== 'file' || ! part.file.uri || part.file.bytes ) {
		return part;
	}
	const match = DATA_URI_PATTERN.exec( part.file.uri );
	if ( ! match ) {
		return part;
	}
	const { uri, ...file } = part.file;
	return {
		...part,
		file: {
			...file,
			mimeType: file.mimeType ?? match[ 1 ] ?? 'application/octet-stream',
			bytes: match[ 3 ],
		},
	};
}

/**
 * Build the A2A 0.3 message the request sends
 * @param message   - The enhanced message
 * @param contextId - The conversation the message belongs to
 * @param taskId    - The task the message continues, if any
 * @returns The message in its wire form
 */
function toWireMessage( message: Message, contextId: string, taskId?: string ): Message {
	return {
		...message,
		kind: 'message',
		parts: message.parts.map( toWirePart ),
		contextId,
		...( taskId && { taskId } ),
	};
}

/**
 * Prepare a request for execution
 * @param params           - Send message parameters
 * @param config           - Request configuration
 * @param options          - Request options
 * @param toolProvider     - Optional tool provider
 * @param contextProvider  - Optional context provider
 * @param defaultSessionId - Default session ID
 * @returns Promise resolving to prepared request data
 */
export async function prepareRequest(
	params: SendMessageParams,
	config: RequestConfig,
	options: RequestOptions,
	toolProvider?: any,
	contextProvider?: any,
	defaultSessionId?: string
) {
	const { message, sessionId, taskId, metadata } = params;
	const { agentId, agentUrl, authProvider } = config;
	const { isStreaming = false } = options;

	// A2A names the conversation in `message.contextId`. A new conversation gets
	// a fresh context, which the server answers in.
	const effectiveSessionId = sessionId || defaultSessionId || createContextId();
	const fullAgentUrl = constructAgentUrl( agentUrl, agentId );

	// Enhance message with tools and context
	const enhancedMessage = await enhanceMessage( message, toolProvider, contextProvider );

	const requestParams: MessageSendParams = {
		message: toWireMessage( enhancedMessage, effectiveSessionId, taskId ),
		...( metadata && { metadata } ),
	};

	const request = createSendMessageRequest(
		requestParams,
		isStreaming ? 'message/stream' : 'message/send'
	);

	// Get headers
	const headers = await getHeaders( authProvider, isStreaming );

	// Log the request details
	logRequest( 'POST', fullAgentUrl, headers, request );

	return {
		request,
		headers,
		enhancedMessage,
		effectiveSessionId,
		fullAgentUrl,
	};
}

/**
 * Execute a non-streaming request
 * @param preparedRequest - Prepared request data
 * @param config          - Request configuration
 * @param options         - Request options (including external abort signal)
 * @returns Promise resolving to the response task
 */
export async function executeRequest(
	preparedRequest: Awaited< ReturnType< typeof prepareRequest > >,
	config: RequestConfig,
	options: RequestOptions = {}
): Promise< Task > {
	const { request, headers, fullAgentUrl } = preparedRequest;
	const { timeout, credentials } = config;
	const { abortSignal: externalSignal } = options;

	// Always create timeout protection
	const { timeoutId, controller: timeoutController } = createTimeoutHandler( timeout );

	// Combine external signal with timeout if provided
	const signal = externalSignal
		? combineSignals( timeoutController.signal, externalSignal )
		: timeoutController.signal;

	try {
		const fetchOptions = createFetchOptions(
			headers,
			JSON.stringify( request ),
			signal,
			credentials
		);

		logger( 'Making request to %s with options: %O', fullAgentUrl, {
			method: fetchOptions.method,
			headers: fetchOptions.headers,
		} );

		const response = await fetch( fullAgentUrl, fetchOptions );

		clearTimeout( timeoutId );

		// Validate HTTP response
		validateHttpResponse( response );

		const data = ( await response.json() ) as JsonRpcResponse< Task >;

		// Log the response
		logger( 'Response from %s: %d %O', fullAgentUrl, response.status, formatObject( data ) );

		// Validate JSON-RPC response and return result
		try {
			return validateJsonRpcResponse( data, 'request' );
		} catch ( error ) {
			if ( error instanceof Error && data?.result?.ai_credits !== undefined ) {
				Object.assign( error, { aiCredits: data.result.ai_credits } );
			}
			throw error;
		}
	} catch ( error ) {
		handleRequestError( error, timeoutId, 'request' );
	}
}

/**
 * Execute a streaming request
 * @param preparedRequest - Prepared request data
 * @param config          - Request configuration
 * @param options         - Request options (including external abort signal)
 * @returns Async iterable of task updates
 */
export async function* executeStreamingRequest(
	preparedRequest: Awaited< ReturnType< typeof prepareRequest > >,
	config: RequestConfig,
	options: RequestOptions
): AsyncIterable< TaskUpdate > {
	const { request, headers, fullAgentUrl } = preparedRequest;
	const { credentials } = config;
	const {
		streamingTimeout = 60000,
		abortSignal: externalSignal,
		enableTokenStreaming = false,
	} = options;

	const { timeoutId, controller } = createTimeoutHandler( streamingTimeout );

	// Combine external signal with timeout if provided
	const signal = externalSignal
		? combineSignals( controller.signal, externalSignal )
		: controller.signal;

	try {
		const requestBody = JSON.stringify( request );

		const fetchOptions = createFetchOptions( headers, requestBody, signal, credentials );

		const response = await fetch( fullAgentUrl, fetchOptions );

		clearTimeout( timeoutId );

		// Validate streaming response
		validateStreamingResponse( response, 'streaming request' );

		// Check if response.body exists
		if ( ! response.body ) {
			throw new Error( 'Response body is null - server may not support streaming' );
		}

		yield* parseSSEStream( response.body as ReadableStream< Uint8Array >, {
			supportDeltas: enableTokenStreaming,
		} );
	} catch ( error ) {
		handleRequestError( error, timeoutId, 'streaming request' );
	}
}
