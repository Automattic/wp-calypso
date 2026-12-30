import { wpcom } from '../wpcom-fetcher';

export function disconnectDomain( domainName: string ): Promise< void > {
	return wpcom.req.get( {
		path: `/domains/${ encodeURIComponent( domainName ) }/disconnect-domain-from-site`,
	} );
}
