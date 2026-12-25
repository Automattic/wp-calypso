import { wpcom } from '../wpcom-fetcher';

export async function fetchPHPVersion( siteId: number ): Promise< string > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/php-version`,
		apiNamespace: 'wpcom/v2',
	} );
}
