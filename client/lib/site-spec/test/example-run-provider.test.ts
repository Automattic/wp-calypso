/**
 * @vitest-environment jsdom
 */
import { type Mock, vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import {
	createExampleRunProvider,
	normalizeExampleRunError,
	type ExampleRunSnapshot,
} from '../example-run-provider';

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: {
		req: {
			get: vi.fn(),
			post: vi.fn(),
		},
	},
} ) );

function makeSnapshot( overrides: Partial< ExampleRunSnapshot > = {} ): ExampleRunSnapshot {
	return {
		run_id: 'run_a',
		run_version: 1,
		session_id: 'sess_1',
		example: { key: 'talks-test', revision: 'v1', title: 'Talks' },
		route: 'preview',
		ownership: 'unpaid_preview',
		site_id: 123,
		site: { id: 123, address: 'https://talks-preview.wordpress.com' },
		destination: 'ready',
		personalization: 'collecting',
		answer_revision: 1,
		applied_revision: 1,
		facts: [],
		next_fact: null,
		pages: [],
		changed_routes: [],
		issues: [],
		actions: [ 'answer', 'resolve', 'cancel' ],
		can_approve: false,
		review_token: null,
		preview: {
			url: 'https://talks-preview.wordpress.com/?token=v1',
			embed: true,
			expires_at: '2026-12-14T19:00:00Z',
		},
		failed_operation: null,
		handoff: null,
		poll_after_ms: 2000,
		...overrides,
	};
}

function setDocumentHidden( hidden: boolean ) {
	Object.defineProperty( document, 'hidden', {
		configurable: true,
		value: hidden,
	} );
}

describe( 'example-run-provider', () => {
	const mockGet = wpcom.req.get as Mock;
	const mockPost = wpcom.req.post as Mock;

	beforeEach( () => {
		vi.clearAllMocks();
		setDocumentHidden( false );
	} );

	afterEach( () => {
		vi.useRealTimers();
		setDocumentHidden( false );
	} );

	it( 'maps each action to its request', async () => {
		vi.useFakeTimers();
		const initial = makeSnapshot( { run_version: 4, answer_revision: 2 } );
		const ctrl = createExampleRunProvider( { runId: 'run_a', initialSnapshot: initial } );

		mockPost.mockResolvedValueOnce( makeSnapshot( { run_version: 5, answer_revision: 3 } ) );
		await ctrl.provider.saveAnswers( {
			operationId: 'op-save',
			baseAnswerRevision: 2,
			changes: [
				{ key: 'audience', op: 'set', value: 'Library directors' },
				{ key: 'tagline', op: 'clear' },
				{ key: 'bio', op: 'decline' },
			],
		} );
		expect( mockPost ).toHaveBeenNthCalledWith(
			1,
			{ path: '/big-sky/example-runs/run_a/answers', apiNamespace: 'wpcom/v2' },
			{
				operation_id: 'op-save',
				base_answer_revision: 2,
				changes: [
					{ key: 'audience', op: 'set', value: 'Library directors' },
					{ key: 'tagline', op: 'clear' },
					{ key: 'bio', op: 'decline' },
				],
			}
		);

		mockPost.mockResolvedValueOnce( makeSnapshot( { run_version: 6 } ) );
		await ctrl.provider.resolveIssue( {
			operationId: 'op-resolve',
			issueId: 'issue_1',
			pageVersion: 'pv_9',
			choice: 'keep_edit',
		} );
		expect( mockPost ).toHaveBeenNthCalledWith(
			2,
			{ path: '/big-sky/example-runs/run_a/resolve', apiNamespace: 'wpcom/v2' },
			{
				operation_id: 'op-resolve',
				run_version: 5,
				issue_id: 'issue_1',
				page_version: 'pv_9',
				choice: 'keep_edit',
			}
		);

		mockPost.mockResolvedValueOnce( makeSnapshot( { run_version: 7 } ) );
		await ctrl.provider.retry( {
			operationId: 'op-retry',
			failedOperationId: 'op-failed-1',
		} );
		expect( mockPost ).toHaveBeenNthCalledWith(
			3,
			{ path: '/big-sky/example-runs/run_a/retry', apiNamespace: 'wpcom/v2' },
			{
				operation_id: 'op-retry',
				run_version: 6,
				failed_operation_id: 'op-failed-1',
			}
		);

		// Provider holds run_version 7, yet approve must send the caller's explicit runVersion, answerRevision and reviewToken.
		mockPost.mockResolvedValueOnce(
			makeSnapshot( {
				run_version: 8,
				personalization: 'approved',
				handoff: { url: 'https://talks-preview.wordpress.com/wp-admin/', kind: 'editor' },
			} )
		);
		await ctrl.provider.approve( {
			operationId: 'op-approve',
			runVersion: 5,
			answerRevision: 3,
			reviewToken: 'rev_tok_42',
		} );
		expect( mockPost ).toHaveBeenNthCalledWith(
			4,
			{ path: '/big-sky/example-runs/run_a/approve', apiNamespace: 'wpcom/v2' },
			{
				operation_id: 'op-approve',
				run_version: 5,
				answer_revision: 3,
				review_token: 'rev_tok_42',
			}
		);

		// Cancel on a separate open run controller.
		ctrl.destroy();
		const cancelCtrl = createExampleRunProvider( {
			runId: 'run_b',
			initialSnapshot: makeSnapshot( { run_id: 'run_b', run_version: 11 } ),
		} );
		mockPost.mockResolvedValueOnce(
			makeSnapshot( { run_id: 'run_b', run_version: 12, personalization: 'cancelled' } )
		);
		await cancelCtrl.provider.cancel( { operationId: 'op-cancel' } );
		expect( mockPost ).toHaveBeenNthCalledWith(
			5,
			{ path: '/big-sky/example-runs/run_b/cancel', apiNamespace: 'wpcom/v2' },
			{
				operation_id: 'op-cancel',
				run_version: 11,
			}
		);

		cancelCtrl.destroy();
	} );

	it( 'repeats the same body for the same operation', async () => {
		vi.useFakeTimers();
		const ctrl = createExampleRunProvider( {
			runId: 'run_a',
			initialSnapshot: makeSnapshot( { run_version: 4, poll_after_ms: 2000 } ),
		} );

		mockPost.mockRejectedValueOnce( new Error( 'network drop' ) );
		await expect(
			ctrl.provider.resolveIssue( {
				operationId: 'op-same',
				issueId: 'issue_a',
				pageVersion: 'pv_1',
				choice: 'revise',
			} )
		).rejects.toMatchObject( { code: 'network', retryable: true } );

		// A newer snapshot arrives via polling before the caller retries the same operationId.
		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 9, poll_after_ms: 2000 } ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( ctrl.provider.getSnapshot()?.run_version ).toBe( 9 );

		mockPost.mockResolvedValueOnce( makeSnapshot( { run_version: 10 } ) );
		await ctrl.provider.resolveIssue( {
			operationId: 'op-same',
			issueId: 'issue_a',
			pageVersion: 'pv_1',
			choice: 'revise',
		} );

		expect( mockPost ).toHaveBeenCalledTimes( 2 );
		expect( mockPost.mock.calls[ 1 ][ 1 ] ).toEqual( mockPost.mock.calls[ 0 ][ 1 ] );
		expect( mockPost.mock.calls[ 1 ][ 1 ].run_version ).toBe( 4 );

		ctrl.destroy();
	} );

	it( 'ignores an older snapshot', async () => {
		vi.useFakeTimers();
		const current = makeSnapshot( { run_version: 10, poll_after_ms: 2000 } );
		const ctrl = createExampleRunProvider( { runId: 'run_a', initialSnapshot: current } );
		const listener = vi.fn();
		ctrl.provider.subscribe( listener );

		// Older snapshot from a poll with a different preview must still be ignored.
		mockGet.mockResolvedValueOnce(
			makeSnapshot( {
				run_version: 9,
				preview: {
					url: 'https://talks-preview.wordpress.com/?token=older-poll',
					embed: true,
					expires_at: '2026-12-14T18:00:00Z',
				},
			} )
		);
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( ctrl.provider.getSnapshot() ).toBe( current );
		expect( listener ).not.toHaveBeenCalled();

		// Older snapshot from an action with a different preview must still be ignored.
		mockPost.mockResolvedValueOnce(
			makeSnapshot( {
				run_version: 8,
				preview: {
					url: 'https://talks-preview.wordpress.com/?token=older-action',
					embed: true,
					expires_at: '2026-12-14T17:00:00Z',
				},
			} )
		);
		await ctrl.provider.saveAnswers( {
			operationId: 'op-old-reply',
			baseAnswerRevision: 1,
			changes: [],
		} );
		expect( ctrl.provider.getSnapshot() ).toBe( current );
		expect( listener ).not.toHaveBeenCalled();

		// With a held error, an older snapshot must not clear the error or notify.
		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'transient' ), { status: 503 } ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		const heldError = ctrl.provider.getError();
		expect( heldError ).toMatchObject( { status: 503, retryable: true } );
		listener.mockClear();

		mockGet.mockResolvedValueOnce(
			makeSnapshot( {
				run_version: 7,
				preview: {
					url: 'https://talks-preview.wordpress.com/?token=older-during-error',
					embed: true,
					expires_at: '2026-12-14T16:00:00Z',
				},
			} )
		);
		await vi.advanceTimersByTimeAsync( 4000 );
		expect( ctrl.provider.getSnapshot() ).toBe( current );
		expect( ctrl.provider.getError() ).toBe( heldError );
		expect( listener ).not.toHaveBeenCalled();

		mockPost.mockResolvedValueOnce(
			makeSnapshot( {
				run_version: 6,
				preview: {
					url: 'https://talks-preview.wordpress.com/?token=older-action-during-error',
					embed: true,
					expires_at: '2026-12-14T15:00:00Z',
				},
			} )
		);
		await ctrl.provider.cancel( { operationId: 'op-old-cancel' } );
		expect( ctrl.provider.getSnapshot() ).toBe( current );
		expect( ctrl.provider.getError() ).toBe( heldError );
		expect( listener ).not.toHaveBeenCalled();

		ctrl.destroy();
	} );

	it( 'accepts a renewed preview URL', async () => {
		vi.useFakeTimers();
		const initial = makeSnapshot( { run_version: 5, poll_after_ms: 2000 } );
		const ctrl = createExampleRunProvider( { runId: 'run_a', initialSnapshot: initial } );
		const listener = vi.fn();
		ctrl.provider.subscribe( listener );

		// Identical snapshot at same run_version does not notify or replace reference.
		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 5, poll_after_ms: 2000 } ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( ctrl.provider.getSnapshot() ).toBe( initial );
		expect( listener ).not.toHaveBeenCalled();

		// Same run_version with a renewed preview URL replaces and notifies.
		const renewed = makeSnapshot( {
			run_version: 5,
			poll_after_ms: 2000,
			preview: {
				url: 'https://talks-preview.wordpress.com/?token=v2',
				embed: true,
				expires_at: '2026-12-14T20:00:00Z',
			},
		} );
		mockGet.mockResolvedValueOnce( renewed );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( ctrl.provider.getSnapshot() ).toBe( renewed );
		expect( listener ).toHaveBeenCalledTimes( 1 );

		ctrl.destroy();
	} );

	it( 'runs one poll for all subscribers', async () => {
		vi.useFakeTimers();
		const initial = makeSnapshot( { run_version: 3, poll_after_ms: 4000 } );
		const ctrl = createExampleRunProvider( { runId: 'run_a', initialSnapshot: initial } );

		const sub1 = vi.fn();
		const sub2 = vi.fn();
		ctrl.provider.subscribe( sub1 );
		ctrl.provider.subscribe( sub2 );

		expect( vi.getTimerCount() ).toBe( 1 );

		let resolveFirstGet: ( s: ExampleRunSnapshot ) => void = () => {};
		mockGet.mockImplementationOnce(
			() =>
				new Promise< ExampleRunSnapshot >( ( resolve ) => {
					resolveFirstGet = resolve;
				} )
		);

		await vi.advanceTimersByTimeAsync( 3999 );
		expect( mockGet ).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync( 1 );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );
		expect( mockGet ).toHaveBeenCalledWith(
			{ path: '/big-sky/example-runs/run_a', apiNamespace: 'wpcom/v2' },
			{ since: 3 }
		);

		// While the first GET is in flight, no second GET starts.
		await vi.advanceTimersByTimeAsync( 10_000 );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );

		// Resolve with a zero delay -> clamped to 1000ms (never a tight loop).
		resolveFirstGet( makeSnapshot( { run_version: 4, poll_after_ms: 0 } ) );
		await Promise.resolve();
		await Promise.resolve();

		expect( sub1 ).toHaveBeenCalledTimes( 1 );
		expect( sub2 ).toHaveBeenCalledTimes( 1 );

		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 5, poll_after_ms: -500 } ) );
		await vi.advanceTimersByTimeAsync( 999 );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );
		await vi.advanceTimersByTimeAsync( 1 );
		expect( mockGet ).toHaveBeenCalledTimes( 2 );
		expect( mockGet ).toHaveBeenLastCalledWith(
			{ path: '/big-sky/example-runs/run_a', apiNamespace: 'wpcom/v2' },
			{ since: 4 }
		);

		// Missing or non-numeric delay defaults to 2000ms.
		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 6, poll_after_ms: undefined } ) );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( mockGet ).toHaveBeenCalledTimes( 3 );

		mockGet.mockResolvedValueOnce(
			makeSnapshot( { run_version: 7, poll_after_ms: 'bad' as unknown as number } )
		);
		await vi.advanceTimersByTimeAsync( 1999 );
		expect( mockGet ).toHaveBeenCalledTimes( 3 );
		await vi.advanceTimersByTimeAsync( 1 );
		expect( mockGet ).toHaveBeenCalledTimes( 4 );

		// Excessive delay is clamped to 30_000ms.
		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 8, poll_after_ms: 120_000 } ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( mockGet ).toHaveBeenCalledTimes( 5 );

		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 9, poll_after_ms: 2000 } ) );
		await vi.advanceTimersByTimeAsync( 29_999 );
		expect( mockGet ).toHaveBeenCalledTimes( 5 );
		await vi.advanceTimersByTimeAsync( 1 );
		expect( mockGet ).toHaveBeenCalledTimes( 6 );

		ctrl.destroy();
	} );

	it( 'backs off after a failed poll and recovers', async () => {
		vi.useFakeTimers();

		// 1) Failed first poll (resume with no snapshot yet).
		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'unavailable' ), { status: 503 } ) );
		const ctrl = createExampleRunProvider( { runId: 'run_a' } );
		const listener = vi.fn();
		ctrl.provider.subscribe( listener );

		await vi.advanceTimersByTimeAsync( 0 );
		expect( ctrl.provider.getSnapshot() ).toBeNull();
		expect( ctrl.provider.getError() ).toMatchObject( { status: 503, retryable: true } );
		expect( listener ).toHaveBeenCalledTimes( 1 );

		// 2) First backoff is 4000ms -> succeeds with run_version 2, resetting error & backoff.
		const snap2 = makeSnapshot( { run_version: 2, poll_after_ms: 2000 } );
		mockGet.mockResolvedValueOnce( snap2 );
		await vi.advanceTimersByTimeAsync( 3999 );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );
		await vi.advanceTimersByTimeAsync( 1 );
		expect( mockGet ).toHaveBeenCalledTimes( 2 );
		expect( ctrl.provider.getSnapshot() ).toBe( snap2 );
		expect( ctrl.provider.getError() ).toBeNull();

		// 3) Later failed poll keeps last snapshot and grows backoff (4s -> 8s -> 16s -> 32s -> 60s cap).
		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'err1' ), { status: 500 } ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( mockGet ).toHaveBeenCalledTimes( 3 );
		expect( ctrl.provider.getSnapshot() ).toBe( snap2 );
		expect( ctrl.provider.getError() ).toMatchObject( {
			code: 'unknown',
			status: 500,
			retryable: true,
		} );

		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'err2' ), { status: 500 } ) );
		await vi.advanceTimersByTimeAsync( 4000 );
		expect( mockGet ).toHaveBeenCalledTimes( 4 );

		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'err3' ), { status: 500 } ) );
		await vi.advanceTimersByTimeAsync( 8000 );
		expect( mockGet ).toHaveBeenCalledTimes( 5 );

		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'err4' ), { status: 500 } ) );
		await vi.advanceTimersByTimeAsync( 16_000 );
		expect( mockGet ).toHaveBeenCalledTimes( 6 );

		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'err5' ), { status: 500 } ) );
		await vi.advanceTimersByTimeAsync( 32_000 );
		expect( mockGet ).toHaveBeenCalledTimes( 7 );

		// Capped at 60_000ms.
		mockGet.mockRejectedValueOnce( Object.assign( new Error( 'err6' ), { status: 500 } ) );
		await vi.advanceTimersByTimeAsync( 59_999 );
		expect( mockGet ).toHaveBeenCalledTimes( 7 );
		await vi.advanceTimersByTimeAsync( 1 );
		expect( mockGet ).toHaveBeenCalledTimes( 8 );

		// Recovery at next 60_000ms poll resets delay back to poll_after_ms (2000ms) and clears error.
		mockGet.mockResolvedValueOnce( snap2 );
		await vi.advanceTimersByTimeAsync( 60_000 );
		expect( mockGet ).toHaveBeenCalledTimes( 9 );
		expect( ctrl.provider.getError() ).toBeNull();

		// 4) Unanswered poll times out after 30_000ms -> network error, retryable, keeps snapshot.
		mockGet.mockImplementationOnce( () => new Promise( () => {} ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( mockGet ).toHaveBeenCalledTimes( 10 );

		await vi.advanceTimersByTimeAsync( 29_999 );
		expect( ctrl.provider.getError() ).toBeNull();
		await vi.advanceTimersByTimeAsync( 1 );
		expect( ctrl.provider.getSnapshot() ).toBe( snap2 );
		expect( ctrl.provider.getError() ).toEqual( {
			code: 'network',
			message: '',
			status: null,
			field: null,
			reason: null,
			recovery: null,
			retryable: true,
			facts: null,
		} );

		// Retries after 4000ms backoff and recovers.
		const snap3 = makeSnapshot( { run_version: 3, poll_after_ms: 2000 } );
		mockGet.mockResolvedValueOnce( snap3 );
		await vi.advanceTimersByTimeAsync( 4000 );
		expect( mockGet ).toHaveBeenCalledTimes( 11 );
		expect( ctrl.provider.getSnapshot() ).toBe( snap3 );
		expect( ctrl.provider.getError() ).toBeNull();

		ctrl.destroy();
	} );

	it( 'pauses while the tab is hidden', async () => {
		vi.useFakeTimers();
		setDocumentHidden( true );

		const ctrl = createExampleRunProvider( {
			runId: 'run_a',
			initialSnapshot: makeSnapshot( { run_version: 2, poll_after_ms: 1000 } ),
		} );

		await vi.advanceTimersByTimeAsync( 10_000 );
		expect( mockGet ).not.toHaveBeenCalled();

		// Becoming visible sends one GET immediately.
		mockGet.mockResolvedValueOnce( makeSnapshot( { run_version: 3, poll_after_ms: 2000 } ) );
		setDocumentHidden( false );
		document.dispatchEvent( new Event( 'visibilitychange' ) );

		await Promise.resolve();
		await Promise.resolve();
		expect( mockGet ).toHaveBeenCalledTimes( 1 );

		// Hiding again suppresses subsequent scheduled polls.
		setDocumentHidden( true );
		document.dispatchEvent( new Event( 'visibilitychange' ) );
		await vi.advanceTimersByTimeAsync( 10_000 );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );

		ctrl.destroy();
	} );

	it( 'stops when it is torn down', async () => {
		vi.useFakeTimers();
		const removeSpy = vi.spyOn( document, 'removeEventListener' );

		let resolveLateGet: ( s: ExampleRunSnapshot ) => void = () => {};
		mockGet.mockImplementationOnce(
			() =>
				new Promise< ExampleRunSnapshot >( ( resolve ) => {
					resolveLateGet = resolve;
				} )
		);

		const ctrl = createExampleRunProvider( { runId: 'run_a' } );
		const listener = vi.fn();
		ctrl.provider.subscribe( listener );

		expect( mockGet ).toHaveBeenCalledTimes( 1 );
		ctrl.destroy();

		expect( vi.getTimerCount() ).toBe( 0 );
		expect( removeSpy ).toHaveBeenCalledWith( 'visibilitychange', expect.any( Function ) );

		// Late reply neither notifies nor updates snapshot.
		resolveLateGet( makeSnapshot( { run_version: 99 } ) );
		await Promise.resolve();
		await Promise.resolve();
		expect( listener ).not.toHaveBeenCalled();
		expect( ctrl.provider.getSnapshot() ).toBeNull();

		// Visibility changes after teardown trigger no GET.
		document.dispatchEvent( new Event( 'visibilitychange' ) );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );

		removeSpy.mockRestore();
	} );

	it( 'stops only on a closed run', async () => {
		vi.useFakeTimers();

		// Terminal states stop polling: approved+handoff, cancelled, destination=expired, and 403.
		const terminalSnapshots = [
			makeSnapshot( {
				run_version: 2,
				personalization: 'approved',
				handoff: { url: 'https://talks-preview.wordpress.com/wp-admin/', kind: 'editor' },
			} ),
			makeSnapshot( { run_version: 2, personalization: 'cancelled' } ),
			makeSnapshot( { run_version: 2, destination: 'expired' } ),
		];

		for ( const terminal of terminalSnapshots ) {
			mockGet.mockClear();
			const ctrl = createExampleRunProvider( { runId: 'run_t', initialSnapshot: terminal } );
			await vi.advanceTimersByTimeAsync( 10_000 );
			expect( mockGet ).not.toHaveBeenCalled();
			ctrl.destroy();
		}

		// 403 stops polling.
		mockGet.mockClear();
		mockGet.mockRejectedValueOnce(
			Object.assign( new Error( 'Forbidden' ), { status: 403, code: 'forbidden' } )
		);
		const forbiddenCtrl = createExampleRunProvider( { runId: 'run_403' } );
		await vi.advanceTimersByTimeAsync( 0 );
		await vi.advanceTimersByTimeAsync( 60_000 );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );
		forbiddenCtrl.destroy();

		// Non-terminal states keep polling: cancelling, approved without handoff, unknown values.
		const nonTerminalSnapshots = [
			makeSnapshot( { run_version: 2, personalization: 'cancelling', poll_after_ms: 1000 } ),
			makeSnapshot( {
				run_version: 2,
				personalization: 'approved',
				handoff: null,
				poll_after_ms: 1000,
			} ),
			makeSnapshot( {
				run_version: 2,
				personalization: 'future_state',
				destination: 'future_dest',
				poll_after_ms: 1000,
			} ),
		];

		for ( const nonTerminal of nonTerminalSnapshots ) {
			mockGet.mockClear();
			mockGet.mockResolvedValueOnce( nonTerminal );
			const ctrl = createExampleRunProvider( { runId: 'run_open', initialSnapshot: nonTerminal } );
			await vi.advanceTimersByTimeAsync( 1000 );
			expect( mockGet ).toHaveBeenCalledTimes( 1 );
			ctrl.destroy();
		}
	} );

	it( 'returns only the contract error fields', async () => {
		vi.useFakeTimers();
		const wpError = Object.assign( new Error( 'Stale answers' ), {
			method: 'POST',
			path: '/big-sky/example-runs/run_a/answers',
			body: { changes: [ { key: 'audience', op: 'set', value: 'SECRET_ANSWER' } ] },
			status: 409,
			statusCode: 409,
			code: 'stale_answers',
			data: {
				status: 409,
				field: 'base_answer_revision',
				reason: 'outdated',
				recovery: 'refresh',
				retryable: false,
				trace_id: 'trace_xyz',
				facts: [ { key: 'audience', reason: 'too_long', extra: 'strip-me' } ],
			},
		} );

		const normalized = normalizeExampleRunError( wpError );
		expect( Object.keys( normalized ).sort() ).toEqual( [
			'code',
			'facts',
			'field',
			'message',
			'reason',
			'recovery',
			'retryable',
			'status',
		] );
		expect( normalized ).toEqual( {
			code: 'stale_answers',
			message: 'Stale answers',
			status: 409,
			field: 'base_answer_revision',
			reason: 'outdated',
			recovery: 'refresh',
			retryable: false,
			facts: [ { key: 'audience', reason: 'too_long' } ],
		} );
		expect( 'body' in normalized ).toBe( false );
		expect( 'method' in normalized ).toBe( false );
		expect( 'path' in normalized ).toBe( false );
		expect( 'statusCode' in normalized ).toBe( false );
		expect( 'data' in normalized ).toBe( false );

		// Error without status becomes network with retryable: true.
		expect( normalizeExampleRunError( new Error( 'Failed to fetch' ) ) ).toEqual( {
			code: 'network',
			message: '',
			status: null,
			field: null,
			reason: null,
			recovery: null,
			retryable: true,
			facts: null,
		} );

		// Unlisted error codes become unknown, retryable only for 429 and 5xx.
		expect(
			normalizeExampleRunError(
				Object.assign( new Error( 'teapot' ), { status: 418, code: 'teapot' } )
			)
		).toMatchObject( { code: 'unknown', status: 418, retryable: false } );
		expect(
			normalizeExampleRunError(
				Object.assign( new Error( 'rate' ), { status: 429, code: 'rate_limit' } )
			)
		).toMatchObject( { code: 'unknown', status: 429, retryable: true } );
		expect(
			normalizeExampleRunError(
				Object.assign( new Error( 'oops' ), { status: 502, code: 'bad_gateway' } )
			)
		).toMatchObject( { code: 'unknown', status: 502, retryable: true } );

		// Provider rejection strips real WPError fields and refreshes snapshot before rejecting stale_answers.
		const ctrl = createExampleRunProvider( {
			runId: 'run_a',
			initialSnapshot: makeSnapshot( { run_version: 2, answer_revision: 1 } ),
		} );
		const refreshed = makeSnapshot( { run_version: 3, answer_revision: 2 } );
		mockPost.mockRejectedValueOnce( wpError );
		mockGet.mockResolvedValueOnce( refreshed );

		let caught: unknown;
		try {
			await ctrl.provider.saveAnswers( {
				operationId: 'op-stale',
				baseAnswerRevision: 1,
				changes: [ { key: 'audience', op: 'set', value: 'SECRET_ANSWER' } ],
			} );
		} catch ( err ) {
			caught = err;
		}

		expect( Object.keys( caught as Record< string, unknown > ).sort() ).toEqual( [
			'code',
			'facts',
			'field',
			'message',
			'reason',
			'recovery',
			'retryable',
			'status',
		] );
		expect( caught ).toEqual( normalized );
		expect( ctrl.provider.getSnapshot() ).toBe( refreshed );

		// Non-stale action rejection (exiting through the default throw) must also strip all raw WPError fields.
		const nonStaleWpError = Object.assign( new Error( 'Stale run' ), {
			method: 'POST',
			path: '/big-sky/example-runs/run_a/answers',
			body: { changes: [ { key: 'audience', op: 'set', value: 'SECRET_ANSWER_NON_STALE' } ] },
			status: 409,
			statusCode: 409,
			code: 'stale_run',
			data: {
				status: 409,
				field: 'run_version',
				reason: 'version_mismatch',
				recovery: 'reload',
				retryable: false,
				trace_id: 'trace_non_stale',
			},
		} );
		mockPost.mockRejectedValueOnce( nonStaleWpError );

		let caughtNonStale: unknown;
		try {
			await ctrl.provider.saveAnswers( {
				operationId: 'op-stale-run',
				baseAnswerRevision: 2,
				changes: [ { key: 'audience', op: 'set', value: 'SECRET_ANSWER_NON_STALE' } ],
			} );
		} catch ( err ) {
			caughtNonStale = err;
		}

		const expectedNonStale = {
			code: 'stale_run',
			message: 'Stale run',
			status: 409,
			field: 'run_version',
			reason: 'version_mismatch',
			recovery: 'reload',
			retryable: false,
			facts: null,
		};
		expect( Object.keys( caughtNonStale as Record< string, unknown > ).sort() ).toEqual( [
			'code',
			'facts',
			'field',
			'message',
			'reason',
			'recovery',
			'retryable',
			'status',
		] );
		expect( caughtNonStale ).toEqual( expectedNonStale );
		expect( JSON.stringify( caughtNonStale ) ).not.toContain( 'SECRET_ANSWER_NON_STALE' );

		const heldNonStaleError = ctrl.provider.getError();
		expect(
			Object.keys( heldNonStaleError as unknown as Record< string, unknown > ).sort()
		).toEqual( [
			'code',
			'facts',
			'field',
			'message',
			'reason',
			'recovery',
			'retryable',
			'status',
		] );
		expect( heldNonStaleError ).toEqual( expectedNonStale );
		expect( JSON.stringify( heldNonStaleError ) ).not.toContain( 'SECRET_ANSWER_NON_STALE' );

		ctrl.destroy();
	} );
} );
