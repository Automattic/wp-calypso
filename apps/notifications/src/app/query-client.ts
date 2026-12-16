import { notificationInboxQuery } from '@automattic/api-queries';
import { MutationCache, QueryClient } from '@tanstack/react-query';

let revision = 0;
export const getRevision = () => revision;

function createClient() {
	const client = new QueryClient( {
		// A refresh after a write must not join a read started before it.
		mutationCache: new MutationCache( {
			onSuccess: () => {
				revision++;
			},
		} ),
		defaultOptions: {
			queries: { gcTime: 0, retry: false, networkMode: 'always', refetchOnWindowFocus: false },
			mutations: { gcTime: 0, networkMode: 'always' },
		},
	} );
	client.setQueryDefaults( notificationInboxQuery.queryKey, notificationInboxQuery );
	return client;
}

export let queryClient = createClient();

export function resetQueryClient() {
	queryClient.unmount();
	queryClient = createClient();
	// Resume scoped mutations that were waiting when the tab lost focus.
	queryClient.mount();
}
