import { extractProgressDataFromMessage, extractTextFromMessage, generateMessageId } from '../core';
import { logger } from '../logger';
import type {
	Message,
	Task,
	TaskArtifactUpdateEvent,
	TaskStatusUpdateEvent,
	TaskUpdate,
	TextPart,
} from '../../types/index';

/**
 * Parse a stream chunk from a server-sent events stream.
 * This function processes an incoming chunk of data, potentially combined with a buffer
 * from previous chunks, and extracts events.
 *
 * An event is emitted when its `data:` field is terminated by a blank-line delimiter,
 * OR when the trailing `data:` payload already parses as complete JSON even though no
 * delimiter has arrived yet. The latter lets WPCOM streams that hold the connection open
 * (e.g. `input-required` tool calls) surface a complete event immediately instead of
 * waiting for a delimiter or stream close. Payloads that do not yet parse as valid JSON
 * stay in `nextBuffer` until a later chunk completes them.
 * @param chunk
 * @param buffer
 */
export function parseStreamChunk(
	chunk: string,
	buffer: string = ''
): { events: Record< string, any >[]; nextBuffer: string } {
	const events: Record< string, any >[] = [];
	// Combine the existing buffer with the new chunk
	const currentStreamData = buffer + chunk;
	let eventPayload = ''; // Accumulates data for the current event
	let lastCompleteEventEnd = 0; // Track where the last complete event ended

	// Process the stream data line by line
	// An SSE event can span multiple lines starting with "data:"
	// and is typically terminated by a blank line.
	let searchStartIndex = 0;
	while ( searchStartIndex < currentStreamData.length ) {
		const newlineIndex = currentStreamData.indexOf( '\n', searchStartIndex );
		// If newlineIndex is -1, it means the rest of currentStreamData is a single line (or empty)
		const line =
			newlineIndex === -1
				? currentStreamData.substring( searchStartIndex )
				: currentStreamData.substring( searchStartIndex, newlineIndex );

		const fieldLine = line.trimStart();

		if ( fieldLine.startsWith( 'data:' ) ) {
			// If eventPayload is not empty, it means this data line is a continuation
			// of a multi-line data field for the current event. SSE spec says to join with a newline character.
			if ( eventPayload !== '' ) {
				eventPayload += '\n';
			}
			// Add the data part of the line (stripping "data: " or "data:")
			eventPayload += fieldLine.substring( fieldLine.startsWith( 'data: ' ) ? 6 : 5 );
		} else if ( line.trim() === '' ) {
			// Blank line: indicates the end of an event
			if ( eventPayload ) {
				try {
					events.push( JSON.parse( eventPayload ) );
					// Mark where this complete event ended
					lastCompleteEventEnd = newlineIndex === -1 ? currentStreamData.length : newlineIndex + 1;
				} catch ( e ) {
					// Log the error and the problematic eventPayload
					logger( 'Failed to parse SSE event: %o', e );
					logger( 'Problematic payload: %s', eventPayload );
				}
				eventPayload = ''; // Reset for the next event
			}
		}
		// Lines not starting with "data:" and not blank (e.g., "event:", "id:", "retry:", comments) are ignored
		// for data extraction in this simplified parser.

		if ( newlineIndex === -1 ) {
			// Reached the end of currentStreamData
			searchStartIndex = currentStreamData.length;
		} else {
			// Move past the current line and its newline character
			searchStartIndex = newlineIndex + 1;
		}
	}

	if ( eventPayload ) {
		try {
			events.push( JSON.parse( eventPayload ) );
			lastCompleteEventEnd = currentStreamData.length;
		} catch {
			// Keep buffering until a later chunk completes the JSON payload or
			// the SSE blank-line delimiter arrives.
		}
	}

	// Return the original SSE format data for any incomplete event
	// This preserves "data: " prefixes for the next call
	const nextBuffer = currentStreamData.substring( lastCompleteEventEnd );

	return { events, nextBuffer };
}

/**
 * Options for parsing SSE streams
 */
export interface ParseSSEStreamOptions {
	/** Whether to yield streamed text from `artifact-update` events. Default: false */
	supportDeltas?: boolean;
}

function isTerminalState( state: string | undefined ): boolean {
	return state === 'completed' || state === 'failed' || state === 'canceled';
}

/**
 * How long to keep processing artifact updates before yielding to the browser
 * for a paint. Keeps live token streaming smooth while letting an
 * already-buffered backlog drain in a handful of frames instead of one chunk
 * per frame.
 */
const DELTA_PACING_FRAME_BUDGET_MS = 16;

/**
 * Upper bound on a single pacing wait. `requestAnimationFrame` can be
 * throttled or paused entirely (hidden tabs, occluded windows, battery
 * saver); without this cap a fully-received answer can take minutes to
 * finish rendering.
 */
const DELTA_PACING_MAX_FRAME_WAIT_MS = 50;

/**
 * Wait for the next animation frame, but never longer than
 * `DELTA_PACING_MAX_FRAME_WAIT_MS`.
 */
function waitForNextFrame(): Promise< void > {
	return new Promise< void >( ( resolve ) => {
		let settled = false;
		// The timeout callback cannot fire before `rafId` below is
		// initialized: timers only run after the current task completes.
		const timeoutId = setTimeout( () => {
			settled = true;
			if ( typeof cancelAnimationFrame !== 'undefined' ) {
				// eslint-disable-next-line @typescript-eslint/no-use-before-define
				cancelAnimationFrame( rafId );
			}
			resolve();
		}, DELTA_PACING_MAX_FRAME_WAIT_MS );
		const rafId = requestAnimationFrame( () => {
			if ( settled ) {
				return;
			}
			settled = true;
			clearTimeout( timeoutId );
			resolve();
		} );
	} );
}

/**
 * Build the task update for a `task` or `status-update` result.
 * @param result        - The result
 * @param fallbackId    - The task ID to use when the result names none
 * @returns The task update
 */
function toStatusUpdate( result: Task | TaskStatusUpdateEvent, fallbackId: string ): TaskUpdate {
	const taskId = ( result.kind === 'status-update' ? result.taskId : result.id ) ?? fallbackId;
	const statusMessage: Message = result.status?.message || {
		role: 'agent',
		kind: 'message',
		parts: [],
		messageId: generateMessageId(),
	};
	const progress = extractProgressDataFromMessage( statusMessage );
	const final =
		( result.kind === 'status-update' && result.final === true ) ||
		isTerminalState( result.status?.state );

	return {
		id: taskId,
		...( result.contextId && { contextId: result.contextId } ),
		status: result.status,
		final,
		...( result.ai_credits !== undefined && { aiCredits: result.ai_credits } ),
		text: extractTextFromMessage( statusMessage ),
		progressMessage: progress?.summary,
		progressPhase: progress?.phase,
		kind: 'status',
	};
}

/**
 * Parse an A2A 0.3 SSE stream and yield task updates.
 *
 * `task` and `status-update` results become `status` updates. Text streamed in
 * `artifact-update` results becomes `delta` updates that carry the text of the
 * current artifact so far: an `append` chunk adds onto it, and any other chunk
 * starts a new one.
 * @param stream  - The readable stream to parse
 * @param options - Configuration options for parsing
 */
export async function* parseSSEStream(
	stream: ReadableStream< Uint8Array >,
	options: ParseSSEStreamOptions = {}
): AsyncIterable< TaskUpdate > {
	const { supportDeltas = false } = options;
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	let currentTaskId: string | null = null;
	let currentContextId: string | undefined;
	let artifactId: string | null = null;
	let artifactText = '';
	let hasProcessedDelta = false;
	let lastFrameYieldTime = 0;

	const processArtifactUpdate = ( result: TaskArtifactUpdateEvent ): TaskUpdate | null => {
		const chunk = ( result.artifact?.parts ?? [] )
			.filter( ( part ): part is TextPart => part.kind === 'text' )
			.map( ( part ) => part.text )
			.join( '' );

		if ( result.append === true && artifactId === result.artifact?.artifactId ) {
			artifactText += chunk;
		} else {
			artifactId = result.artifact?.artifactId ?? null;
			artifactText = chunk;
		}

		const taskId = result.taskId ?? currentTaskId;
		if ( ! taskId ) {
			return null;
		}

		return {
			id: taskId,
			...( ( result.contextId ?? currentContextId ) && {
				contextId: result.contextId ?? currentContextId,
			} ),
			status: {
				state: 'working',
				message: {
					role: 'agent',
					kind: 'message',
					parts: artifactText ? [ { kind: 'text', text: artifactText } ] : [],
					messageId: generateMessageId(),
				},
			},
			final: false,
			text: artifactText,
			kind: 'delta',
			delta: { deltaType: 'content', content: chunk },
		};
	};

	const processEvents = async function* (
		events: Record< string, any >[]
	): AsyncIterable< TaskUpdate > {
		for ( let i = 0; i < events.length; i++ ) {
			const event = events[ i ];
			const result = event.result as
				Task | TaskStatusUpdateEvent | TaskArtifactUpdateEvent | undefined;

			const streamError = event.error
				? new Error( `Streaming error: ${ event.error.message }` )
				: null;
			if ( streamError && ! ( result && 'status' in result && result.status ) ) {
				throw streamError;
			}

			if ( result?.kind === 'artifact-update' ) {
				if ( supportDeltas ) {
					// Pace streamed text for smoother rendering, but only when the
					// processing budget since the last frame yield is exhausted —
					// never one frame per chunk, and never delaying the first chunk.
					if ( typeof requestAnimationFrame !== 'undefined' ) {
						if ( ! hasProcessedDelta ) {
							lastFrameYieldTime = Date.now();
						} else if ( Date.now() - lastFrameYieldTime >= DELTA_PACING_FRAME_BUDGET_MS ) {
							await waitForNextFrame();
							lastFrameYieldTime = Date.now();
						}
						hasProcessedDelta = true;
					}

					const update = processArtifactUpdate( result );
					if ( update ) {
						yield update;
					}
				}
			} else if (
				( result?.kind === 'status-update' || result?.kind === 'task' ) &&
				result.status
			) {
				const update = toStatusUpdate( result, currentTaskId ?? '' );
				if ( update.id ) {
					currentTaskId = update.id;
				}
				if ( update.contextId ) {
					currentContextId = update.contextId;
				}
				// A whole message closes the artifact being streamed: its text is in the
				// status message, and the next streamed text starts a new artifact.
				artifactId = null;
				artifactText = '';

				yield update;
			}

			if ( streamError ) {
				throw streamError;
			}
		}
	};

	try {
		while ( true ) {
			const { done, value } = await reader.read();
			if ( done ) {
				break;
			}

			const chunk = decoder.decode( value, { stream: true } );
			const { events, nextBuffer } = parseStreamChunk( chunk, buffer );

			if ( events && Array.isArray( events ) ) {
				yield* processEvents( events );
			}

			buffer = nextBuffer;
		}

		const finalChunk = decoder.decode();
		const { events, nextBuffer } = parseStreamChunk( finalChunk, buffer );
		if ( events.length > 0 ) {
			yield* processEvents( events );
		}

		if ( nextBuffer.trim() ) {
			const flushed = parseStreamChunk( '\n\n', nextBuffer );
			if ( flushed.events.length > 0 ) {
				yield* processEvents( flushed.events );
			}
			if ( flushed.nextBuffer.trim() ) {
				logger( 'Discarding incomplete SSE payload at stream end: %s', flushed.nextBuffer );
			}
		}
	} finally {
		reader.releaseLock();
	}
}

/**
 * Convert a streaming response to a final task result
 * @param stream
 */
export async function streamToTask( stream: AsyncIterable< TaskUpdate > ): Promise< Task > {
	let finalTask: Task | null = null;

	for await ( const update of stream ) {
		if ( update.final && update.status ) {
			finalTask = {
				id: update.id,
				...( update.contextId && { contextId: update.contextId } ),
				status: update.status,
				...( update.aiCredits !== undefined && { ai_credits: update.aiCredits } ),
			};
		}
	}

	if ( ! finalTask ) {
		throw new Error( 'Stream ended without a final task result' );
	}

	return finalTask;
}
