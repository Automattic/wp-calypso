import { notificationInboxQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { emptyInbox } from './inbox-cache';
import { queryClient } from './query-client';

export function useInboxQuery< T >( select: ( state: typeof emptyInbox ) => T ): T {
	return useQuery(
		{ queryKey: notificationInboxQuery.queryKey, initialData: emptyInbox, select },
		queryClient
	).data;
}
