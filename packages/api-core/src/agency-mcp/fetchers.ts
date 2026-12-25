import { wpcom } from '../wpcom-fetcher';
import type { McpSettings, McpSettingsUpdate } from './types';

export async function fetchAgencyMcpSettings( agencyId: number ): Promise< McpSettings > {
	return wpcom.req.get( {
		path: `/agency/${ agencyId }/a4a-mcp/settings`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function updateAgencyMcpSettings(
	agencyId: number,
	input: McpSettingsUpdate
): Promise< McpSettings > {
	return wpcom.req.post(
		{
			path: `/agency/${ agencyId }/a4a-mcp/settings`,
			apiNamespace: 'wpcom/v2',
		},
		input
	);
}
