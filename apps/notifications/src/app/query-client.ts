import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient( {
	defaultOptions: {
		queries: { gcTime: 0, retry: false, networkMode: 'always', refetchOnWindowFocus: false },
		mutations: { gcTime: 0, networkMode: 'always' },
	},
} );
