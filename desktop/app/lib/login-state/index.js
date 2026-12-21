const STATE_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

let pendingState = null;

function isValidState( state ) {
	return typeof state === 'string' && STATE_PATTERN.test( state );
}

/**
 * Remembers the `state` of the login attempt the app has just started.
 * Only the latest attempt is kept.
 * @param {string} state The `state` sent on the authorize URL.
 * @returns {boolean} Whether the state was accepted.
 */
function startLoginAttempt( state ) {
	if ( ! isValidState( state ) ) {
		return false;
	}
	pendingState = state;
	return true;
}

/**
 * Checks an incoming `state` against the pending login attempt, and ends the attempt
 * when it matches, so that a token URL can only be used once.
 * @param {string|null|undefined} state The `state` from the incoming token URL.
 * @returns {boolean} Whether the state belongs to the pending login attempt.
 */
function finishLoginAttempt( state ) {
	if ( ! pendingState || ! isValidState( state ) || state !== pendingState ) {
		return false;
	}
	pendingState = null;
	return true;
}

module.exports = { isValidState, startLoginAttempt, finishLoginAttempt };
