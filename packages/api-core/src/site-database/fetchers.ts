import { wpcom } from '../wpcom-fetcher';

export async function fetchPhpMyAdminToken( siteId: number ): Promise< string > {
	const { token } = await wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/pma/token`,
		apiNamespace: 'wpcom/v2',
	} );
	return token;
}
