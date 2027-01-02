import { wpcom } from '../wpcom-fetcher';

export function disconnectDomain( domainName: string ): Promise< void > {
	return wpcom.req.post( {
		path: `/domains/${ encodeURIComponent( domainName ) }/disconnect-domain-from-site`,
	} );
}
