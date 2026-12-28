import { wpcom } from '../wpcom-fetcher';

export async function revokeAccountSession( sessionId: string ): Promise< void > {
	await wpcom.req.post( {
		path: `/me/sessions/${ encodeURIComponent( sessionId ) }`,
		apiNamespace: 'wpcom/v2',
		method: 'DELETE',
	} );
}
