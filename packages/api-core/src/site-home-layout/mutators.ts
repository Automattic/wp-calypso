import { wpcom } from '../wpcom-fetcher';

/** Skips a My Home view, e.g. `VIEW_REACTIVATE_EXPIRED_PLAN`, on every surface that reads the layout. */
export async function skipHomeLayoutView( siteId: number, view: string ): Promise< void > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/home/layout/skip`,
		apiNamespace: 'wpcom/v2',
		body: { view },
	} );
}
