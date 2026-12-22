import { wpcom } from '../wpcom-fetcher';
import type { SslAutoProvisionResult } from './types';

export function provisionSslCertificate( domainName: string ): Promise< void > {
	return wpcom.req.post( {
		// The trailing slash stops nginx from rejecting `.md` domains as file requests.
		path: `/domains/ssl/${ encodeURIComponent( domainName ) }/`,
		apiNamespace: 'wpcom/v2',
	} );
}

export function autoProvisionSslCertificate(
	domainName: string
): Promise< SslAutoProvisionResult > {
	return wpcom.req.post( {
		path: `/domains/ssl/${ encodeURIComponent( domainName ) }/auto-provision`,
		apiNamespace: 'wpcom/v2',
	} );
}
