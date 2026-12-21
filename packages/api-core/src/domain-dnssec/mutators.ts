import { wpcom } from '../wpcom-fetcher';
import type { DNSSECCustomKey, DNSSECResponse } from './types';

export async function updateDNSSEC( domain: string, enabled: boolean ): Promise< DNSSECResponse > {
	return wpcom.req.post( {
		// The trailing slash stops nginx from rejecting `.md` domains as file requests.
		path: `/domains/dnssec/${ encodeURIComponent( domain ) }/`,
		apiNamespace: 'wpcom/v2',
		...( ! enabled && { method: 'DELETE' } ),
	} );
}

export async function setCustomDNSSEC(
	domain: string,
	keys: DNSSECCustomKey[]
): Promise< DNSSECResponse > {
	return wpcom.req.put(
		{
			// The trailing slash stops nginx from rejecting `.md` domains as file requests.
			path: `/domains/dnssec/${ encodeURIComponent( domain ) }/`,
			apiNamespace: 'wpcom/v2',
			// Without this, `wpcom.req.put()` sends a POST, which is the route that enables DNSSEC.
			method: 'PUT',
		},
		{
			data: {
				cryptokeys: keys.map( ( key ) => ( {
					dnskey: {
						...key,
						rdata: `${ key.flags } ${ key.protocol } ${ key.algorithm } ${ key.public_key }`,
					},
				} ) ),
			},
		}
	);
}
