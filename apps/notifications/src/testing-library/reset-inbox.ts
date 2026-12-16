import { notificationInboxQuery } from '@automattic/api-queries';
import { queryClient } from '../app/query-client';

export function resetInbox() {
	queryClient.removeQueries( { queryKey: notificationInboxQuery.queryKey } );
}
