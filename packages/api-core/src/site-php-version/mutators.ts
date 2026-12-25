import { wpcom } from '../wpcom-fetcher';

export async function updatePHPVersion( siteId: number, version: string ) {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/php-version`,
			apiNamespace: 'wpcom/v2',
		},
		{ version }
	);
}
