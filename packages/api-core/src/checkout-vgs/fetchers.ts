import { wpcom } from '../wpcom-fetcher';
import type { VgsVaultId } from './types';

export async function fetchVgsVaultId(): Promise< VgsVaultId > {
	return await wpcom.req.get( {
		path: '/transact/vgs/wpcom/vault-id',
		apiNamespace: 'wpcom/v2',
	} );
}
