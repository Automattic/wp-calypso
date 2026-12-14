type ErrorType =
	| 'aborted'
	| 'call_running'
	| 'canvas_moved'
	| 'correction_failed'
	| 'invalid_input'
	| 'no_page_open'
	| 'page_not_read'
	| 'page_opening'
	| 'tool_unavailable';

// Kept beside the failure rather than in it, so agents get the same errors and results.
const errorTypes = new WeakMap< object, ErrorType >();

/**
 * Marks an error or a failed result with its type for Tracks, which never gets the message: it can
 * repeat what the agent sent.
 */
export function withErrorType< Failure extends object >(
	errorType: ErrorType,
	failure: Failure
): Failure {
	errorTypes.set( failure, errorType );

	return failure;
}

export function getErrorType( failure: unknown ): ErrorType | 'ability_error' {
	const errorType = errorTypes.get( failure as object );

	if ( errorType ) {
		return errorType;
	}

	// The abilities API's own schema check, in the browser and on the server.
	return ( failure as { code?: unknown } | undefined )?.code === 'ability_invalid_input'
		? 'invalid_input'
		: 'ability_error';
}
