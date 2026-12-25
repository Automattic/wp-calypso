import { wpcom } from '../wpcom-fetcher';
import type { DefensiveModeSettings, DefensiveModeSettingsUpdate } from './types';

export async function updateEdgeCacheDefensiveModeSettings(
	siteId: number,
	data: DefensiveModeSettingsUpdate
): Promise< DefensiveModeSettings > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/edge-cache/defensive-mode`,
			apiNamespace: 'wpcom/v2',
		},
		data
	);
}
