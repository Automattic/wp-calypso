/**
 * Check if a URL uses the `http:` or `https:` protocol.
 *
 * Relative and protocol-relative URLs resolve against the current page, so they count as http(s) URLs.
 * @param url - The URL to check.
 * @returns True if the URL is an http(s) URL, false otherwise.
 */
export function isHttpUrl( url: string | null | undefined ): boolean {
	if ( ! url ) {
		return false;
	}

	try {
		const { protocol } = new URL( url, window.location.href );
		return protocol === 'http:' || protocol === 'https:';
	} catch {
		return false;
	}
}
