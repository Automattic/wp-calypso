import { wpcom } from '../wpcom-fetcher';

export async function fetchStaticFile404Setting( siteId: number ): Promise< string > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/static-file-404`,
		apiNamespace: 'wpcom/v2',
	} );
}
