import { wpcom } from '../wpcom-fetcher';

export async function updateStaticFile404Setting( siteId: number, setting: string ) {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/static-file-404`,
			apiNamespace: 'wpcom/v2',
		},
		{ setting }
	);
}
