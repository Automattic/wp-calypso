import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSSEStream, streamToTask } from './streaming';
import type { TaskUpdate } from '../../types';

const encoder = new TextEncoder();

function sseEvent( envelope: unknown ): string {
	return `data: ${ JSON.stringify( envelope ) }\n\n`;
}

function streamFromEvents( events: unknown[] ): ReadableStream< Uint8Array > {
	return new ReadableStream( {
		start( controller ) {
			for ( const event of events ) {
				controller.enqueue( encoder.encode( sseEvent( event ) ) );
			}
			controller.close();
		},
	} );
}

function statusUpdate(
	state: string,
	parts: unknown[] = [],
	extra: Record< string, unknown > = {}
): Record< string, unknown > {
	return {
		jsonrpc: '2.0',
		id: 'req-1',
		result: {
			kind: 'status-update',
			taskId: 'task-1',
			contextId: 'ctx-1',
			status: {
				state,
				message: { kind: 'message', messageId: `msg-${ state }`, role: 'agent', parts },
				timestamp: '2026-01-01T00:00:00Z',
			},
			final: [ 'completed', 'failed', 'canceled', 'input-required' ].includes( state ),
			...extra,
		},
	};
}

function artifactUpdate(
	text: string,
	{ artifactId = 'artifact-1', append = true, lastChunk = false } = {}
): Record< string, unknown > {
	return {
		jsonrpc: '2.0',
		id: 'req-1',
		result: {
			kind: 'artifact-update',
			taskId: 'task-1',
			contextId: 'ctx-1',
			artifact: { artifactId, parts: [ { kind: 'text', text } ] },
			append,
			lastChunk,
		},
	};
}

function toolDeltaUpdate(
	toolCallId: string,
	deltaType: 'tool_name' | 'tool_argument',
	content: string,
	append = true
): Record< string, unknown > {
	return {
		jsonrpc: '2.0',
		id: 'req-1',
		result: {
			kind: 'artifact-update',
			taskId: 'task-1',
			contextId: 'ctx-1',
			artifact: {
				artifactId: toolCallId,
				parts: [
					{
						kind: 'data',
						data: {
							type: 'delta',
							deltaType,
							content,
							toolCallId,
							...( deltaType === 'tool_name' && { toolCallName: content } ),
						},
					},
				],
			},
			append,
		},
	};
}

const toolCallPart = {
	kind: 'data',
	data: {
		toolCallId: 'call-site-title',
		toolId: 'wpcom__site_title',
		arguments: { title: 'Example Site' },
	},
};

async function collect(
	stream: ReadableStream< Uint8Array >,
	options?: Parameters< typeof parseSSEStream >[ 1 ]
): Promise< TaskUpdate[] > {
	const updates: TaskUpdate[] = [];
	for await ( const update of parseSSEStream( stream, options ) ) {
		updates.push( update );
	}
	return updates;
}

function streamFromRaw( payload: string ): ReadableStream< Uint8Array > {
	return new ReadableStream( {
		start( controller ) {
			controller.enqueue( encoder.encode( payload ) );
			controller.close();
		},
	} );
}

describe( 'parseSSEStream', () => {
	it( 'builds streamed text from artifact appends and ends with the full reply', async () => {
		const updates = await collect(
			streamFromEvents( [
				statusUpdate( 'working' ),
				artifactUpdate( 'Hel', { append: false } ),
				artifactUpdate( 'lo ' ),
				artifactUpdate( 'world', { lastChunk: true } ),
				statusUpdate( 'completed', [ { kind: 'text', text: 'Hello world' } ] ),
			] ),
			{ supportDeltas: true }
		);

		expect( updates.map( ( update ) => update.kind ) ).toEqual( [
			'status',
			'delta',
			'delta',
			'delta',
			'status',
		] );
		expect( updates.slice( 1, 4 ).map( ( update ) => update.text ) ).toEqual( [
			'Hel',
			'Hello ',
			'Hello world',
		] );
		expect( updates[ 2 ] ).toMatchObject( {
			id: 'task-1',
			contextId: 'ctx-1',
			final: false,
			delta: { deltaType: 'content', content: 'lo ' },
			status: {
				state: 'working',
				message: { role: 'agent', parts: [ { kind: 'text', text: 'Hello ' } ] },
			},
		} );
		expect( updates[ 4 ] ).toMatchObject( {
			id: 'task-1',
			contextId: 'ctx-1',
			final: true,
			text: 'Hello world',
			status: { state: 'completed' },
		} );
	} );

	it( 'starts new text when a whole message or a new artifact closes the current one', async () => {
		// The reducer in useAgentChat uses `kind` to detect utterance
		// boundaries: every non-final text-bearing status event represents
		// a completed model utterance and should rotate to a fresh streaming
		// bubble.
		const updates = await collect(
			streamFromEvents( [
				artifactUpdate( 'Let me check.', { append: false } ),
				statusUpdate( 'working', [ { kind: 'text', text: 'Let me check.' } ], { final: false } ),
				artifactUpdate( 'Found', { artifactId: 'artifact-2' } ),
				artifactUpdate( ' it.', { artifactId: 'artifact-2' } ),
				artifactUpdate( 'Fresh', { artifactId: 'artifact-3' } ),
			] ),
			{ supportDeltas: true }
		);

		expect( updates.map( ( update ) => [ update.kind, update.text, update.final ] ) ).toEqual( [
			[ 'delta', 'Let me check.', false ],
			[ 'status', 'Let me check.', false ],
			[ 'delta', 'Found', false ],
			[ 'delta', 'Found it.', false ],
			[ 'delta', 'Fresh', false ],
		] );
	} );

	it( 'shows each streamed tool call taking shape beside the reply text, until a whole message', async () => {
		const updates = await collect(
			streamFromEvents( [
				artifactUpdate( 'Designing', { append: false } ),
				toolDeltaUpdate( 'call-1', 'tool_name', 'big-sky/stream-page-design', false ),
				toolDeltaUpdate( 'call-1', 'tool_argument', '{"markup":"<p>Hi' ),
				toolDeltaUpdate( 'call-2', 'tool_name', 'search', false ),
				artifactUpdate( '…' ),
				toolDeltaUpdate( 'call-1', 'tool_argument', '</p>"}' ),
				statusUpdate( 'working', [ toolCallPart ], { final: false } ),
				toolDeltaUpdate( 'call-3', 'tool_name', 'search', false ),
			] ),
			{ supportDeltas: true }
		);

		const shape = ( update: TaskUpdate ) => [
			update.kind,
			update.text,
			update.status.message?.parts.flatMap( ( part ) =>
				part.kind === 'data'
					? [ [ part.data.toolCallId, part.data.toolId, part.data.arguments ] ]
					: []
			),
		];
		expect( updates.map( shape ) ).toEqual( [
			[ 'delta', 'Designing', [] ],
			[ 'delta', 'Designing', [ [ 'call-1', 'big-sky/stream-page-design', {} ] ] ],
			[
				'delta',
				'Designing',
				[ [ 'call-1', 'big-sky/stream-page-design', { _raw: '{"markup":"<p>Hi' } ] ],
			],
			[
				'delta',
				'Designing',
				[
					[ 'call-1', 'big-sky/stream-page-design', { _raw: '{"markup":"<p>Hi' } ],
					[ 'call-2', 'search', {} ],
				],
			],
			[
				'delta',
				'Designing…',
				[
					[ 'call-1', 'big-sky/stream-page-design', { _raw: '{"markup":"<p>Hi' } ],
					[ 'call-2', 'search', {} ],
				],
			],
			[
				'delta',
				'Designing…',
				[
					[ 'call-1', 'big-sky/stream-page-design', { markup: '<p>Hi</p>' } ],
					[ 'call-2', 'search', {} ],
				],
			],
			[ 'status', '', [ [ 'call-site-title', 'wpcom__site_title', { title: 'Example Site' } ] ] ],
			[ 'delta', '', [ [ 'call-3', 'search', {} ] ] ],
		] );
		expect( updates[ 2 ].delta ).toMatchObject( {
			deltaType: 'tool_argument',
			content: '{"markup":"<p>Hi',
			toolCallId: 'call-1',
		} );
	} );

	it( 'ignores artifact updates when supportDeltas is false', async () => {
		const updates = await collect(
			streamFromEvents( [
				artifactUpdate( 'Hello', { append: false } ),
				toolDeltaUpdate( 'call-1', 'tool_name', 'search', false ),
				statusUpdate( 'completed', [ { kind: 'text', text: 'Hello' } ] ),
			] )
		);

		expect( updates ).toHaveLength( 1 );
		expect( updates[ 0 ] ).toMatchObject( { kind: 'status', final: true, text: 'Hello' } );
	} );

	it( 'reads the task and context of an input-required client tool call', async () => {
		const updates = await collect(
			streamFromEvents( [ statusUpdate( 'input-required', [ toolCallPart ] ) ] )
		);

		expect( updates ).toHaveLength( 1 );
		expect( updates[ 0 ] ).toMatchObject( {
			id: 'task-1',
			contextId: 'ctx-1',
			final: true,
			kind: 'status',
			status: {
				state: 'input-required',
				message: { parts: [ toolCallPart ] },
			},
		} );
	} );

	it( 'reads progress from progress data parts', async () => {
		const updates = await collect(
			streamFromEvents( [
				statusUpdate(
					'working',
					[
						{
							kind: 'data',
							data: { type: 'progress', summary: 'Checking your site…', phase: 'thinking' },
						},
					],
					{ final: false }
				),
			] )
		);

		expect( updates[ 0 ] ).toMatchObject( {
			final: false,
			text: '',
			progressMessage: 'Checking your site…',
			progressPhase: 'thinking',
		} );
	} );

	it( 'reads a task result', async () => {
		const updates = await collect(
			streamFromEvents( [
				{
					jsonrpc: '2.0',
					id: 'req-1',
					result: {
						kind: 'task',
						id: 'task-9',
						contextId: 'ctx-9',
						status: {
							state: 'completed',
							message: {
								kind: 'message',
								messageId: 'msg-9',
								role: 'agent',
								parts: [ { kind: 'text', text: 'Done' } ],
							},
						},
					},
				},
			] )
		);

		expect( updates ).toEqual( [
			expect.objectContaining( {
				id: 'task-9',
				contextId: 'ctx-9',
				final: true,
				text: 'Done',
				kind: 'status',
			} ),
		] );
	} );

	it( 'flushes a final SSE data line when the stream closes without a blank delimiter', async () => {
		const event = statusUpdate( 'input-required', [ toolCallPart ] );
		const updates = await collect( streamFromRaw( `data: ${ JSON.stringify( event ) }` ) );

		expect( updates ).toHaveLength( 1 );
		expect( updates[ 0 ] ).toMatchObject( {
			id: 'task-1',
			contextId: 'ctx-1',
			final: true,
			status: { state: 'input-required', message: { parts: [ toolCallPart ] } },
		} );
	} );

	it( 'parses SSE data lines with leading whitespace', async () => {
		const event = statusUpdate( 'input-required', [ toolCallPart ] );
		const updates = await collect( streamFromRaw( `  data: ${ JSON.stringify( event ) }\n\n` ) );

		expect( updates ).toHaveLength( 1 );
		expect( updates[ 0 ] ).toMatchObject( {
			id: 'task-1',
			final: true,
			status: { state: 'input-required' },
		} );
	} );

	it( 'emits a complete undelimited SSE data line before the stream closes', async () => {
		const event = statusUpdate( 'input-required', [ toolCallPart ] );
		const stream = new ReadableStream< Uint8Array >( {
			start( controller ) {
				controller.enqueue( encoder.encode( `data: ${ JSON.stringify( event ) }` ) );
			},
		} );

		const iterator = parseSSEStream( stream )[ Symbol.asyncIterator ]();
		const result = await Promise.race( [
			iterator.next(),
			new Promise< 'timeout' >( ( resolve ) => setTimeout( () => resolve( 'timeout' ), 50 ) ),
		] );

		expect( result ).not.toBe( 'timeout' );
		expect( result ).toMatchObject( {
			done: false,
			value: {
				id: 'task-1',
				final: true,
				status: { state: 'input-required' },
			},
		} );

		await iterator.return?.();
	} );

	it( 'honors final on non-terminal status updates', async () => {
		const updates = await collect(
			streamFromEvents( [ statusUpdate( 'auth-required', [], { final: true } ) ] )
		);

		expect( updates[ 0 ].final ).toBe( true );
		expect( updates[ 0 ].status.state ).toBe( 'auth-required' );
	} );

	it( 'preserves AI credits from a terminal status update', async () => {
		const aiCredits = {
			policy_id: 'wpcom-site-monthly-v1',
			blog_id: 123,
			preview: true,
			credits_limit: 15_000,
			credits_used: 3_000,
			credits_remaining: 12_000,
			blocked: false,
			exhausted: false,
			resets_at: '2026-10-01T00:00:00+00:00',
		};
		const updates = await collect(
			streamFromEvents( [
				statusUpdate( 'completed', [ { kind: 'text', text: 'Done' } ], {
					ai_credits: aiCredits,
				} ),
			] )
		);

		expect( updates ).toHaveLength( 1 );
		expect( updates[ 0 ].aiCredits ).toEqual( aiCredits );
	} );

	it( 'yields the final failed status of an error frame before throwing its error', async () => {
		const event = {
			...statusUpdate( 'failed', [ { kind: 'text', text: 'Agent request failed' } ], {
				ai_credits: {
					policy_id: 'wpcom-site-monthly-v1',
					blog_id: 123,
					preview: true,
					credits_limit: 15_000,
					credits_used: 15_000,
					credits_remaining: 0,
					blocked: false,
					exhausted: true,
					resets_at: '2026-10-01T00:00:00+00:00',
				},
			} ),
			error: { code: -32000, message: 'Agent request failed' },
		};
		const updates: TaskUpdate[] = [];
		let thrown: unknown;

		try {
			for await ( const update of parseSSEStream( streamFromEvents( [ event ] ) ) ) {
				updates.push( update );
			}
		} catch ( error ) {
			thrown = error;
		}

		expect( updates ).toHaveLength( 1 );
		expect( updates[ 0 ] ).toMatchObject( {
			final: true,
			status: { state: 'failed' },
			aiCredits: { credits_remaining: 0, blocked: false, preview: true },
		} );
		expect( thrown ).toEqual( new Error( 'Streaming error: Agent request failed' ) );
	} );

	it( 'throws an error frame that carries no status', async () => {
		const stream = streamFromEvents( [
			artifactUpdate( 'partial', { append: false } ),
			{ jsonrpc: '2.0', id: 'req-1', error: { code: -32000, message: 'Terminal failure' } },
		] );
		const updates: TaskUpdate[] = [];
		let thrown: unknown;
		try {
			for await ( const update of parseSSEStream( stream, { supportDeltas: true } ) ) {
				updates.push( update );
			}
		} catch ( error ) {
			thrown = error;
		}

		expect( updates ).toHaveLength( 1 );
		expect( thrown ).toEqual( new Error( 'Streaming error: Terminal failure' ) );
	} );

	describe( 'delta pacing', () => {
		afterEach( () => {
			vi.unstubAllGlobals();
			vi.restoreAllMocks();
		} );

		function singleChunkStreamOf( count: number ): ReadableStream< Uint8Array > {
			// One network chunk carrying the whole backlog, which is what the
			// client sees when the server finished while events were buffered.
			const payload = Array.from( { length: count }, ( _, index ) =>
				sseEvent( artifactUpdate( `token-${ index } `, { append: index > 0 } ) )
			).join( '' );
			return streamFromRaw( payload );
		}

		it( 'drains an already-buffered burst of chunks without pacing each one', async () => {
			const rafSpy = vi.fn( ( callback: FrameRequestCallback ) => {
				return setTimeout( () => callback( performance.now() ), 0 ) as unknown as number;
			} );
			vi.stubGlobal( 'requestAnimationFrame', rafSpy );

			const updates = await collect( singleChunkStreamOf( 60 ), { supportDeltas: true } );

			expect( updates ).toHaveLength( 60 );
			expect( updates[ 59 ].text ).toContain( 'token-0 ' );
			expect( updates[ 59 ].text ).toContain( 'token-59' );
			// A buffered backlog must not wait one frame per chunk; only the
			// occasional yield when the processing budget is exhausted.
			expect( rafSpy.mock.calls.length ).toBeLessThanOrEqual( 5 );
		} );

		it( 'delivers all buffered chunks even when requestAnimationFrame never fires', async () => {
			// Hidden tabs and occluded windows throttle or pause rAF
			// entirely; delivery must not stall behind it.
			vi.stubGlobal( 'requestAnimationFrame', vi.fn() );
			// Make every chunk appear to exhaust the processing budget so
			// the pacing path is exercised on each event.
			let fakeNow = 0;
			vi.spyOn( Date, 'now' ).mockImplementation( () => ( fakeNow += 20 ) );

			const updates = await collect( singleChunkStreamOf( 5 ), { supportDeltas: true } );

			expect( updates ).toHaveLength( 5 );
			expect( updates[ 4 ].text ).toContain( 'token-4' );
		}, 3000 );

		it( 'still yields to a frame between chunks once the processing budget is exceeded', async () => {
			const rafSpy = vi.fn( ( callback: FrameRequestCallback ) => {
				return setTimeout( () => callback( performance.now() ), 0 ) as unknown as number;
			} );
			vi.stubGlobal( 'requestAnimationFrame', rafSpy );
			let fakeNow = 0;
			vi.spyOn( Date, 'now' ).mockImplementation( () => ( fakeNow += 20 ) );

			const updates = await collect( singleChunkStreamOf( 5 ), { supportDeltas: true } );

			expect( updates ).toHaveLength( 5 );
			expect( rafSpy.mock.calls.length ).toBeGreaterThanOrEqual( 1 );
		} );
	} );
} );

describe( 'streamToTask', () => {
	async function* updates( values: TaskUpdate[] ) {
		yield* values;
	}
	const finalUpdate: TaskUpdate = {
		id: 'task-1',
		status: { state: 'completed' },
		final: true,
		text: '',
	};

	it.each( [ { credits_remaining: 0, opaque: [ 'value' ] }, null, false, 0, '' ] )(
		'preserves final opaque credit metadata %j in the raw Task field',
		async ( aiCredits ) => {
			const task = await streamToTask( updates( [ { ...finalUpdate, aiCredits } ] ) );
			expect( task.ai_credits ).toBe( aiCredits );
			expect( task ).not.toHaveProperty( 'aiCredits' );
		}
	);

	it( 'does not promote nonfinal metadata or add absent metadata', async () => {
		const task = await streamToTask(
			updates( [
				{ ...finalUpdate, final: false, aiCredits: { credits_remaining: 10 } },
				finalUpdate,
			] )
		);
		expect( task ).toEqual( { id: 'task-1', status: { state: 'completed' } } );
		expect( task ).not.toHaveProperty( 'ai_credits' );
	} );

	it( 'uses the last final snapshot without retaining earlier credits', async () => {
		const task = await streamToTask(
			updates( [
				{ ...finalUpdate, aiCredits: { credits_remaining: 10 } },
				{ ...finalUpdate, id: 'task-2' },
			] )
		);
		expect( task ).toEqual( { id: 'task-2', status: { state: 'completed' } } );
	} );
} );
