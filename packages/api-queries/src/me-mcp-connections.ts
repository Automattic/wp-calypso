import { fetchMcpConnections } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const mcpConnectionsQuery = () =>
	queryOptions( {
		queryKey: [ 'me', 'mcp-connections' ],
		queryFn: fetchMcpConnections,
		// Not persisted: it is read to notice a connection made in another tab, so a restored copy could show one
		// that has since been removed.
		meta: { persist: false },
	} );
