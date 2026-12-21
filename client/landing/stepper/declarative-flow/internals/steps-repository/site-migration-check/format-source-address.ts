import { getUrlParts } from '@automattic/calypso-url';

export function formatSourceAddress( url: string ): string {
	const { hostname, pathname } = getUrlParts( url );
	return hostname ? hostname + ( pathname === '/' ? '' : pathname ) : url;
}
