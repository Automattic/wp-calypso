import { useQuery } from '@tanstack/react-query';
import type { NetworkSnapshot } from './types';

const loadSnapshot = async (): Promise< NetworkSnapshot > => {
	const module = await import( './data/snapshot.json' );
	return module.default as NetworkSnapshot;
};

export function useNetworkSnapshot() {
	return useQuery( {
		queryKey: [ 'reader', 'discover-network', 'snapshot', 'v3' ],
		queryFn: loadSnapshot,
		staleTime: Infinity,
	} );
}
