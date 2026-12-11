import { wpcom } from '../wpcom-fetcher';
import type { DomainPropagationStatus } from './types';

export async function fetchDomainPropagationStatus(
	domainName: string
): Promise< DomainPropagationStatus > {
	return wpcom.req.get( {
		// The trailing slash stops nginx from rejecting `.md` domains as file requests.
		path: `/domains/propagation-status/${ encodeURIComponent( domainName ) }/`,
		apiNamespace: 'wpcom/v2',
	} );
}
