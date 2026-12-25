import { wpcom } from '../wpcom-fetcher';
import type { StagingSyncOptions, StagingSyncResponse } from './types';

export async function createStagingSite( siteId: number ) {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/staging-site`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function deleteStagingSite( stagingSiteId: number, productionSiteId: number ) {
	return wpcom.req.post( {
		method: 'DELETE',
		path: `/sites/${ productionSiteId }/staging-site/${ stagingSiteId }`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function validateStagingSiteQuota( siteId: number ) {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/staging-site/validate-quota`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function pushToStaging(
	productionSiteId: number,
	stagingSiteId: number,
	options: StagingSyncOptions
): Promise< StagingSyncResponse > {
	return wpcom.req.post(
		{
			path: `/sites/${ productionSiteId }/staging-site/push-to-staging/${ stagingSiteId }`,
			apiNamespace: 'wpcom/v2',
		},
		{ options }
	);
}

export async function pullFromStaging(
	productionSiteId: number,
	stagingSiteId: number,
	options: StagingSyncOptions
): Promise< StagingSyncResponse > {
	return wpcom.req.post(
		{
			path: `/sites/${ productionSiteId }/staging-site/pull-from-staging/${ stagingSiteId }`,
			apiNamespace: 'wpcom/v2',
		},
		{ options, allow_woo_sync: 1 }
	);
}
