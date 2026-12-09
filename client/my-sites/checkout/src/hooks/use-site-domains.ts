import { siteDomainsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import type { Domain } from '@automattic/api-core';

const EMPTY_SITE_DOMAINS: Domain[] = [];

export default function useSiteDomains( siteId: number | undefined ): Domain[] {
	const { data } = useQuery( {
		...siteDomainsQuery( siteId ?? 0 ),
		enabled: !! siteId,
	} );

	return data ?? EMPTY_SITE_DOMAINS;
}
