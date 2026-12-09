// Matches OAuth tokens in URLs, plain or URL-encoded, such as the `#access_token=…` fragment of the login redirect.
const TOKEN_PARAM = /(access_token|id_token|refresh_token)(=|%3D)[^&#\s'"]+/gi;

/**
 * Replaces OAuth token values in a log line, so URLs can be logged without leaking credentials.
 * @param {string} text The log line.
 * @returns {string}
 */
function redactTokens( text ) {
	return text.replace( TOKEN_PARAM, '$1$2[redacted]' );
}

module.exports = { redactTokens };
