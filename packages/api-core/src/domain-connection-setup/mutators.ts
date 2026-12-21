import { wpcom } from '../wpcom-fetcher';
import type { DomainMappingStatus } from './types';

export function updateConnectionModeAndGetMappingStatus(
	domainName: string,
	connectionMode: string | null
): Promise< DomainMappingStatus > {
	return wpcom.req.post( `/domains/${ encodeURIComponent( domainName ) }/mapping-status`, {
		mode: connectionMode,
	} );
}
