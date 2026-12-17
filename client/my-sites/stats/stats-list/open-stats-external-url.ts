const ALLOWED_PROTOCOLS = [ 'http:', 'https:' ];

export function isHttpUrl( url: string | null | undefined ): boolean {
	if ( ! url ) {
		return false;
	}

	try {
		return ALLOWED_PROTOCOLS.includes( new URL( url, window.location.href ).protocol );
	} catch {
		return false;
	}
}

export function openStatsExternalUrl( url: string | null | undefined ): void {
	if ( url && isHttpUrl( url ) ) {
		window.open( url, '_blank', 'noopener,noreferrer' );
	}
}
