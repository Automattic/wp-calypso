import { isHttpUrl } from '@automattic/calypso-url';

export function openStatsExternalUrl( url: string | null | undefined ): void {
	if ( url && isHttpUrl( url ) ) {
		window.open( url, '_blank', 'noopener,noreferrer' );
	}
}
