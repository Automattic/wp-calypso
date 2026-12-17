import wpcom from 'calypso/lib/wp';

const EXAMPLE_RUNS_NAMESPACE = 'wpcom/v2';
const EXAMPLE_RUNS_BASE_PATH = '/big-sky/example-runs';

const MIN_POLL_DELAY_MS = 1000;
const MAX_POLL_DELAY_MS = 30_000;
const DEFAULT_POLL_DELAY_MS = 2000;
const MAX_BACKOFF_DELAY_MS = 60_000;
const POLL_TIMEOUT_MS = 30_000;

const KNOWN_ERROR_CODES = new Set( [
	'invalid_site_id',
	'invalid_request',
	'incompatible_flags',
	'intent_required',
	'forbidden',
	'stale_answers',
	'stale_run',
	'operation_conflict',
	'review_changed',
	'destination_unavailable',
	'run_closed',
	'invalid_facts',
	'storage_unavailable',
	'examples_disabled',
] );

export interface ExampleSummary {
	key: string;
	title: string;
	description: string;
}

export interface ExampleRunSite {
	id: number;
	address: string;
}

export interface ExampleRunIntentResponse {
	intent: string;
	example: ExampleSummary;
	site: ExampleRunSite | null;
	expires_at: string;
}

/** An answer given before the run started. Its title is free text, not a fact key. */
export interface ExampleRunStartAnswer {
	title: string;
	answer: string;
}

export type ExampleFactState = 'unset' | 'set' | 'cleared' | 'declined' | ( string & {} );

export interface ExampleFactOption {
	value: string;
	label: string;
}

export interface ExampleRunFact {
	key: string;
	type: string;
	question: string;
	required: boolean;
	max_length?: number | null;
	options: ExampleFactOption[] | null;
	state: ExampleFactState;
	value?: string | null;
}

export interface ExampleRunPage {
	id: string;
	title: string;
	route: string;
	verified_revision: number;
	version: string;
	pending: boolean;
}

export interface ExampleRunIssue {
	id: string;
	key: string;
	fact: string;
	reason: string;
	page: string | null;
	page_version: string;
	current: string;
	proposed: string;
	choices: Array< 'keep_edit' | 'revise' | ( string & {} ) >;
}

export interface ExampleRunPreview {
	url: string;
	embed: boolean;
	expires_at: string;
}

export interface ExampleRunFailedOperation {
	id: string;
	stage: string;
	retryable: boolean;
}

export interface ExampleRunHandoff {
	url: string;
	kind: 'editor' | 'preview' | ( string & {} );
}

export interface ExampleRunSnapshot {
	run_id: string;
	run_version: number;
	session_id: string;
	example: {
		key: string;
		revision: string;
		title: string;
	};
	route: 'supplied' | 'preview' | ( string & {} );
	ownership: 'supplied' | 'unpaid_preview' | 'paid_preview' | ( string & {} );
	site_id: number | null;
	site: ExampleRunSite | null;
	destination: string;
	personalization: string;
	answer_revision: number;
	applied_revision: number;
	facts: ExampleRunFact[];
	next_fact: string | null;
	pages: ExampleRunPage[];
	changed_routes: string[];
	issues: ExampleRunIssue[];
	actions: string[];
	can_approve: boolean;
	review_token: string | null;
	preview: ExampleRunPreview | null;
	failed_operation: ExampleRunFailedOperation | null;
	handoff: ExampleRunHandoff | null;
	poll_after_ms?: number | null;
}

export interface ExampleRunErrorFact {
	key: string;
	reason: string;
}

export interface ExampleRunError {
	code: string;
	message: string;
	status: number | null;
	field: string | null;
	reason: string | null;
	recovery: string | null;
	retryable: boolean;
	facts: ExampleRunErrorFact[] | null;
}

export type ExampleFactChange =
	{ key: string; op: 'set'; value: string } | { key: string; op: 'clear' | 'decline' };

export interface ExampleRunProvider {
	/** Current snapshot, or null while the run starts. */
	getSnapshot(): ExampleRunSnapshot | null;
	/** Calls back after each newer snapshot, a changed `preview` at an equal version, and each request error. Returns the unsubscribe function. */
	subscribe( listener: () => void ): () => void;
	/** Null again after the next good response. */
	getError(): ExampleRunError | null;
	saveAnswers( input: {
		operationId: string;
		baseAnswerRevision: number;
		changes: ExampleFactChange[];
	} ): Promise< ExampleRunSnapshot >;
	resolveIssue( input: {
		operationId: string;
		issueId: string;
		pageVersion: string;
		choice: 'keep_edit' | 'revise';
	} ): Promise< ExampleRunSnapshot >;
	retry( input: { operationId: string; failedOperationId: string } ): Promise< ExampleRunSnapshot >;
	approve( input: {
		operationId: string;
		runVersion: number;
		answerRevision: number;
		reviewToken: string;
	} ): Promise< ExampleRunSnapshot >;
	cancel( input: { operationId: string } ): Promise< ExampleRunSnapshot >;
}

export interface ExampleRunProviderController {
	provider: ExampleRunProvider;
	destroy: () => void;
}

class PollTimeoutError extends Error {
	constructor() {
		super( 'Poll timed out' );
	}
}

export function createOperationId(): string {
	if ( typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ) {
		return crypto.randomUUID();
	}

	const bytes = new Uint8Array( 16 );
	if ( typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function' ) {
		crypto.getRandomValues( bytes );
	} else {
		for ( let i = 0; i < bytes.length; i += 1 ) {
			bytes[ i ] = Math.floor( Math.random() * 256 );
		}
	}
	bytes[ 6 ] = ( bytes[ 6 ] & 0x0f ) | 0x40;
	bytes[ 8 ] = ( bytes[ 8 ] & 0x3f ) | 0x80;
	const hex = Array.from( bytes, ( b ) => b.toString( 16 ).padStart( 2, '0' ) );
	return `${ hex.slice( 0, 4 ).join( '' ) }-${ hex.slice( 4, 6 ).join( '' ) }-${ hex
		.slice( 6, 8 )
		.join( '' ) }-${ hex.slice( 8, 10 ).join( '' ) }-${ hex.slice( 10, 16 ).join( '' ) }`;
}

function readHttpStatus( value: unknown ): number | null {
	if ( typeof value === 'number' && Number.isInteger( value ) && value >= 100 && value <= 599 ) {
		return value;
	}
	return null;
}

function readOptionalString( value: unknown ): string | null {
	return typeof value === 'string' && value.length > 0 ? value : null;
}

function readErrorFacts( value: unknown ): ExampleRunErrorFact[] | null {
	if ( ! Array.isArray( value ) ) {
		return null;
	}

	const facts: ExampleRunErrorFact[] = [];
	for ( const item of value ) {
		if (
			item &&
			typeof item === 'object' &&
			typeof ( item as { key?: unknown } ).key === 'string' &&
			typeof ( item as { reason?: unknown } ).reason === 'string'
		) {
			facts.push( {
				key: ( item as { key: string } ).key,
				reason: ( item as { reason: string } ).reason,
			} );
		}
	}

	return facts;
}

function isRetryableStatus( status: number ): boolean {
	return status === 429 || ( status >= 500 && status <= 599 );
}

export function normalizeExampleRunError( error: unknown ): ExampleRunError {
	if ( error instanceof PollTimeoutError ) {
		return {
			code: 'network',
			message: '',
			status: null,
			field: null,
			reason: null,
			recovery: null,
			retryable: true,
			facts: null,
		};
	}

	const record =
		error && typeof error === 'object' ? ( error as Record< string, unknown > ) : undefined;
	const data =
		record?.data && typeof record.data === 'object'
			? ( record.data as Record< string, unknown > )
			: undefined;

	const status =
		readHttpStatus( record?.status ) ??
		readHttpStatus( record?.statusCode ) ??
		readHttpStatus( data?.status );

	if ( status === null ) {
		return {
			code: 'network',
			message: '',
			status: null,
			field: null,
			reason: null,
			recovery: null,
			retryable: true,
			facts: null,
		};
	}

	let rawCode = '';
	if ( typeof record?.code === 'string' ) {
		rawCode = record.code;
	} else if ( typeof record?.error === 'string' ) {
		rawCode = record.error;
	}
	const isKnownCode = KNOWN_ERROR_CODES.has( rawCode );
	const code = isKnownCode ? rawCode : 'unknown';

	let retryable = isRetryableStatus( status );
	if ( isKnownCode ) {
		if ( typeof data?.retryable === 'boolean' ) {
			retryable = data.retryable;
		} else if ( typeof record?.retryable === 'boolean' ) {
			retryable = record.retryable;
		}
	}

	return {
		code,
		message: typeof record?.message === 'string' ? record.message : '',
		status,
		field: readOptionalString( data?.field ) ?? readOptionalString( record?.field ),
		reason: readOptionalString( data?.reason ) ?? readOptionalString( record?.reason ),
		recovery: readOptionalString( data?.recovery ) ?? readOptionalString( record?.recovery ),
		retryable,
		facts: readErrorFacts( data?.facts ) ?? readErrorFacts( record?.facts ),
	};
}

export function isTerminalExampleRunSnapshot( snapshot: ExampleRunSnapshot | null ): boolean {
	if ( ! snapshot ) {
		return false;
	}

	if ( snapshot.personalization === 'approved' && Boolean( snapshot.handoff?.url ) ) {
		return true;
	}

	if ( snapshot.personalization === 'cancelled' ) {
		return true;
	}

	if ( snapshot.destination === 'expired' ) {
		return true;
	}

	return false;
}

function getPollDelayMs( pollAfterMs: unknown ): number {
	if ( typeof pollAfterMs !== 'number' || ! Number.isFinite( pollAfterMs ) ) {
		return DEFAULT_POLL_DELAY_MS;
	}

	return Math.min( MAX_POLL_DELAY_MS, Math.max( MIN_POLL_DELAY_MS, pollAfterMs ) );
}

function getBackoffDelayMs( consecutiveFailures: number, pollAfterMs: unknown ): number {
	const base = getPollDelayMs( pollAfterMs );
	return Math.min( MAX_BACKOFF_DELAY_MS, base * Math.pow( 2, consecutiveFailures ) );
}

function hasPreviewChanged(
	prev: ExampleRunPreview | null | undefined,
	next: ExampleRunPreview | null | undefined
): boolean {
	if ( prev === next ) {
		return false;
	}

	if ( ! prev || ! next ) {
		return prev !== next;
	}

	return prev.url !== next.url || prev.embed !== next.embed || prev.expires_at !== next.expires_at;
}

function cloneRequestBody< T extends Record< string, unknown > >( body: T ): T {
	return JSON.parse( JSON.stringify( body ) ) as T;
}

function isDocumentHidden(): boolean {
	return typeof document !== 'undefined' && document.hidden === true;
}

export async function fetchExampleRunsList(): Promise< ExampleSummary[] > {
	try {
		const response = ( await wpcom.req.get( {
			path: `${ EXAMPLE_RUNS_BASE_PATH }/examples`,
			apiNamespace: EXAMPLE_RUNS_NAMESPACE,
		} ) ) as { examples?: ExampleSummary[] };

		return Array.isArray( response?.examples ) ? response.examples : [];
	} catch ( error ) {
		throw normalizeExampleRunError( error );
	}
}

export async function requestExampleRunIntent( input: {
	operationId: string;
	exampleKey: string;
	siteId?: number | null;
} ): Promise< ExampleRunIntentResponse > {
	const body: Record< string, unknown > = {
		operation_id: input.operationId,
		example: input.exampleKey,
	};
	if ( input.siteId !== null && input.siteId !== undefined ) {
		body.site_id = input.siteId;
	}

	try {
		return ( await wpcom.req.post(
			{
				path: `${ EXAMPLE_RUNS_BASE_PATH }/intents`,
				apiNamespace: EXAMPLE_RUNS_NAMESPACE,
			},
			body
		) ) as ExampleRunIntentResponse;
	} catch ( error ) {
		throw normalizeExampleRunError( error );
	}
}

export async function startExampleRun( input: {
	operationId: string;
	exampleKey: string;
	intent: string;
	siteId?: number | null;
	answers?: ExampleRunStartAnswer[];
	prompt?: string;
} ): Promise< ExampleRunSnapshot > {
	const body: Record< string, unknown > = {
		operation_id: input.operationId,
		example: input.exampleKey,
		intent: input.intent,
	};
	if ( input.siteId !== null && input.siteId !== undefined ) {
		body.site_id = input.siteId;
	}
	if ( input.answers?.length ) {
		body.answers = input.answers;
	}
	if ( input.prompt ) {
		body.prompt = input.prompt;
	}

	try {
		return ( await wpcom.req.post(
			{
				path: EXAMPLE_RUNS_BASE_PATH,
				apiNamespace: EXAMPLE_RUNS_NAMESPACE,
			},
			body
		) ) as ExampleRunSnapshot;
	} catch ( error ) {
		throw normalizeExampleRunError( error );
	}
}

export function createExampleRunProvider( options: {
	runId: string;
	initialSnapshot?: ExampleRunSnapshot | null;
} ): ExampleRunProviderController {
	const { runId } = options;
	const encodedRunId = encodeURIComponent( runId );

	let snapshot: ExampleRunSnapshot | null = options.initialSnapshot ?? null;
	let lastError: ExampleRunError | null = null;
	let destroyed = false;
	let stoppedByForbidden = false;
	let consecutiveFailures = 0;
	let pollSequence = 0;
	let inFlightPollId: number | null = null;
	let pollTimer: ReturnType< typeof setTimeout > | null = null;
	const activeTimeoutTimers = new Set< ReturnType< typeof setTimeout > >();
	const listeners = new Set< () => void >();
	const operationBodies = new Map< string, Record< string, unknown > >();

	const notify = () => {
		if ( destroyed ) {
			return;
		}
		for ( const listener of Array.from( listeners ) ) {
			listener();
		}
	};

	const clearPollTimer = () => {
		if ( pollTimer !== null ) {
			clearTimeout( pollTimer );
			pollTimer = null;
		}
	};

	const canPoll = () => {
		return ! destroyed && ! stoppedByForbidden && ! isTerminalExampleRunSnapshot( snapshot );
	};

	const withPollTimeout = < T >( promise: Promise< T > ): Promise< T > => {
		return new Promise< T >( ( resolve, reject ) => {
			let settled = false;
			const timer = setTimeout( () => {
				activeTimeoutTimers.delete( timer );
				if ( ! settled ) {
					settled = true;
					reject( new PollTimeoutError() );
				}
			}, POLL_TIMEOUT_MS );
			activeTimeoutTimers.add( timer );

			promise.then(
				( value ) => {
					clearTimeout( timer );
					activeTimeoutTimers.delete( timer );
					if ( ! settled ) {
						settled = true;
						resolve( value );
					}
				},
				( err ) => {
					clearTimeout( timer );
					activeTimeoutTimers.delete( timer );
					if ( ! settled ) {
						settled = true;
						reject( err );
					}
				}
			);
		} );
	};

	const acceptSnapshot = ( incoming: ExampleRunSnapshot ) => {
		if ( destroyed ) {
			return;
		}

		if ( snapshot === null ) {
			snapshot = incoming;
			lastError = null;
			if ( isTerminalExampleRunSnapshot( snapshot ) ) {
				clearPollTimer();
			}
			notify();
			return;
		}

		if ( incoming.run_version < snapshot.run_version ) {
			return;
		}

		if ( incoming.run_version > snapshot.run_version ) {
			snapshot = incoming;
			lastError = null;
			if ( isTerminalExampleRunSnapshot( snapshot ) ) {
				clearPollTimer();
			}
			notify();
			return;
		}

		if ( hasPreviewChanged( snapshot.preview, incoming.preview ) ) {
			snapshot = incoming;
			lastError = null;
			if ( isTerminalExampleRunSnapshot( snapshot ) ) {
				clearPollTimer();
			}
			notify();
			return;
		}

		if ( lastError !== null ) {
			lastError = null;
			notify();
		}
	};

	const requestCurrentSnapshot = (): Promise< ExampleRunSnapshot > => {
		const path = `${ EXAMPLE_RUNS_BASE_PATH }/${ encodedRunId }`;
		if ( snapshot !== null ) {
			return wpcom.req.get(
				{ path, apiNamespace: EXAMPLE_RUNS_NAMESPACE },
				{ since: snapshot.run_version }
			) as Promise< ExampleRunSnapshot >;
		}
		return wpcom.req.get( {
			path,
			apiNamespace: EXAMPLE_RUNS_NAMESPACE,
		} ) as Promise< ExampleRunSnapshot >;
	};

	const pollOnce = async () => {
		if ( ! canPoll() || isDocumentHidden() || inFlightPollId !== null ) {
			return;
		}

		clearPollTimer();
		pollSequence += 1;
		const requestId = pollSequence;
		inFlightPollId = requestId;

		const rawRequest = requestCurrentSnapshot();
		// Prevent an unhandled rejection if this request rejects after timing out or teardown.
		rawRequest.catch( () => {} );

		try {
			const incoming = await withPollTimeout( rawRequest );
			if ( destroyed || inFlightPollId !== requestId ) {
				return;
			}
			inFlightPollId = null;
			consecutiveFailures = 0;
			acceptSnapshot( incoming );
			if ( canPoll() && ! isDocumentHidden() ) {
				scheduleNextPoll( getPollDelayMs( snapshot?.poll_after_ms ) );
			}
		} catch ( rawError ) {
			if ( destroyed || inFlightPollId !== requestId ) {
				return;
			}
			inFlightPollId = null;
			const normalized = normalizeExampleRunError( rawError );
			lastError = normalized;

			if ( normalized.status === 403 ) {
				stoppedByForbidden = true;
				clearPollTimer();
				notify();
				return;
			}

			consecutiveFailures += 1;
			notify();

			if ( canPoll() && ! isDocumentHidden() ) {
				scheduleNextPoll( getBackoffDelayMs( consecutiveFailures, snapshot?.poll_after_ms ) );
			}
		}
	};

	function scheduleNextPoll( delayMs: number ) {
		clearPollTimer();
		if ( ! canPoll() || isDocumentHidden() || inFlightPollId !== null ) {
			return;
		}
		pollTimer = setTimeout( () => {
			pollTimer = null;
			void pollOnce();
		}, delayMs );
	}

	const handleVisibilityChange = () => {
		if ( ! canPoll() ) {
			return;
		}

		if ( isDocumentHidden() ) {
			clearPollTimer();
			return;
		}

		clearPollTimer();
		void pollOnce();
	};

	if ( typeof document !== 'undefined' ) {
		document.addEventListener( 'visibilitychange', handleVisibilityChange );
	}

	const getOrStoreOperationBody = (
		operationId: string,
		buildBody: () => Record< string, unknown >
	): Record< string, unknown > => {
		const existing = operationBodies.get( operationId );
		if ( existing ) {
			return cloneRequestBody( existing );
		}
		const created = cloneRequestBody( buildBody() );
		operationBodies.set( operationId, created );
		return cloneRequestBody( created );
	};

	const refreshAfterStaleAnswers = async () => {
		try {
			const fresh = await requestCurrentSnapshot();
			acceptSnapshot( fresh );
		} catch {
			// Best-effort refresh before rejecting with stale_answers.
		}
	};

	const postAction = async (
		actionPath: string,
		operationId: string,
		buildBody: () => Record< string, unknown >
	): Promise< ExampleRunSnapshot > => {
		const body = getOrStoreOperationBody( operationId, buildBody );
		const path = `${ EXAMPLE_RUNS_BASE_PATH }/${ encodedRunId }/${ actionPath }`;

		try {
			const incoming = ( await wpcom.req.post(
				{ path, apiNamespace: EXAMPLE_RUNS_NAMESPACE },
				body
			) ) as ExampleRunSnapshot;
			acceptSnapshot( incoming );
			return snapshot ?? incoming;
		} catch ( rawError ) {
			const normalized = normalizeExampleRunError( rawError );
			if ( normalized.status === 403 ) {
				stoppedByForbidden = true;
				clearPollTimer();
			}

			if ( normalized.code === 'stale_answers' && ! destroyed ) {
				await refreshAfterStaleAnswers();
				throw normalized;
			}

			if ( ! destroyed ) {
				lastError = normalized;
				notify();
			}
			throw normalized;
		}
	};

	const provider: ExampleRunProvider = {
		getSnapshot() {
			return snapshot;
		},

		subscribe( listener ) {
			if ( destroyed ) {
				return () => {};
			}
			listeners.add( listener );
			return () => {
				listeners.delete( listener );
			};
		},

		getError() {
			return lastError;
		},

		saveAnswers( input ) {
			return postAction( 'answers', input.operationId, () => ( {
				operation_id: input.operationId,
				base_answer_revision: input.baseAnswerRevision,
				changes: input.changes.map( ( change ) =>
					change.op === 'set'
						? { key: change.key, op: 'set', value: change.value }
						: { key: change.key, op: change.op }
				),
			} ) );
		},

		resolveIssue( input ) {
			return postAction( 'resolve', input.operationId, () => ( {
				operation_id: input.operationId,
				run_version: snapshot?.run_version ?? 0,
				issue_id: input.issueId,
				page_version: input.pageVersion,
				choice: input.choice,
			} ) );
		},

		retry( input ) {
			return postAction( 'retry', input.operationId, () => ( {
				operation_id: input.operationId,
				run_version: snapshot?.run_version ?? 0,
				failed_operation_id: input.failedOperationId,
			} ) );
		},

		approve( input ) {
			return postAction( 'approve', input.operationId, () => ( {
				operation_id: input.operationId,
				run_version: input.runVersion,
				answer_revision: input.answerRevision,
				review_token: input.reviewToken,
			} ) );
		},

		cancel( input ) {
			return postAction( 'cancel', input.operationId, () => ( {
				operation_id: input.operationId,
				run_version: snapshot?.run_version ?? 0,
			} ) );
		},
	};

	if ( canPoll() && ! isDocumentHidden() ) {
		if ( snapshot === null ) {
			void pollOnce();
		} else {
			scheduleNextPoll( getPollDelayMs( snapshot.poll_after_ms ) );
		}
	}

	const destroy = () => {
		if ( destroyed ) {
			return;
		}
		destroyed = true;
		inFlightPollId = null;
		clearPollTimer();
		for ( const timer of activeTimeoutTimers ) {
			clearTimeout( timer );
		}
		activeTimeoutTimers.clear();
		listeners.clear();
		if ( typeof document !== 'undefined' ) {
			document.removeEventListener( 'visibilitychange', handleVisibilityChange );
		}
	};

	return { provider, destroy };
}
