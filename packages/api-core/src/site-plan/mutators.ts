import { wpcom } from '../wpcom-fetcher';

export async function restoreSitePlanSoftware( siteId: number ) {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/restore-plan-software`,
		apiNamespace: 'wpcom/v2',
	} );
}
