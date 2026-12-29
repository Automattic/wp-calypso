import { wpcom } from '../wpcom-fetcher';

export async function launchSite( siteId: number ) {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/launch`,
	} );
}
