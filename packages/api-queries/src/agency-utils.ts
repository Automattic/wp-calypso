import { activeAgencyQuery } from './agency';
import { queryClient } from './query-client';
import type { Agency } from '@automattic/api-core';

// Merge rather than replace: the PUT responses may omit fields the
// GET provides (e.g. `user.capabilities`), which gate routes and menus.
export const mergeIntoActiveAgency = ( agency: Agency ) => {
	queryClient.setQueryData( activeAgencyQuery().queryKey, ( previous ) =>
		previous ? { ...previous, ...agency } : agency
	);
};
