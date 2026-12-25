import { wpcom } from '../wpcom-fetcher';

export async function restoreDatabasePassword( siteId: number ) {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/restore-database-password`,
		apiNamespace: 'wpcom/v2',
	} );
}
