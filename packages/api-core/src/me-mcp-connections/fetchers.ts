import { wpcom } from '../wpcom-fetcher';
import type { McpConnections } from './types';

export async function fetchMcpConnections(): Promise< McpConnections > {
	return wpcom.req.get( {
		path: '/me/mcp-connections',
		apiNamespace: 'wpcom/v2',
	} );
}
