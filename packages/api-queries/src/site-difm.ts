import { fetchDifmWebsiteContent, sendDifmOfferBuildRequest } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import type { DifmOfferBuildRequest } from '@automattic/api-core';

export const difmOfferBuildRequestMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'difm-offer-build-request' },
		mutationFn: ( data: DifmOfferBuildRequest ) => sendDifmOfferBuildRequest( siteId, data ),
	} );

export const siteDifmWebsiteContentQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'difm-website-content' ],
		queryFn: () => fetchDifmWebsiteContent( siteId ),
		meta: { persist: false },
		staleTime: Infinity,
	} );
