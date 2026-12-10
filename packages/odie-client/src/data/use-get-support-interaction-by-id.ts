import { isTestModeEnvironment } from '@automattic/zendesk-client';
import { useQuery } from '@tanstack/react-query';
import { SupportInteraction } from '../types';
import { handleSupportInteractionsFetch } from './handle-support-interactions-fetch';

/**
 * Query key of one support interaction. Shared with the code that writes to or
 * invalidates this cache entry, so none of it can drift from the query.
 * @param interactionId - The uuid of the Support Interaction.
 * @param isTestMode - Whether the interaction lives in the staging environment.
 * @returns The query key.
 */
export const getSupportInteractionQueryKey = (
	interactionId: string | null,
	isTestMode: boolean
) => [ 'support-interactions', 'get-interaction-by-id', interactionId, isTestMode ] as const;

class SupportInteractionNotFoundError extends Error {}

/**
 * Get the support interaction.
 * @param interactionId - The uuid of the Support Interaction.
 * @returns The support interaction.
 */
export const useGetSupportInteractionById = ( interactionId: string | null ) => {
	const isTestMode = isTestModeEnvironment();
	const query = useQuery< SupportInteraction >( {
		queryKey: getSupportInteractionQueryKey( interactionId, isTestMode ),
		queryFn: async () => {
			const interaction = ( await handleSupportInteractionsFetch(
				'GET',
				`/${ interactionId }`,
				isTestMode
			) ) as unknown as SupportInteraction;
			const env = isTestMode ? 'staging' : 'production';
			// Getting a support interaction by ID doesn't honor the isTestMode flag, so act as if an
			// interaction from the other environment isn't found, and a new one gets created. This is
			// needed for people who have access to both staging and production.
			// Not in `select`: React Query keeps a `select` error until a later `select` succeeds, so the
			// next interaction would read as not found too while it loads.
			if ( interaction?.environment !== env ) {
				throw new SupportInteractionNotFoundError( 'Support interaction not found' );
			}
			return interaction;
		},
		// Another try won't move the interaction to this environment. Other errors keep React Query's
		// default of 3 retries.
		retry: ( failureCount, error ) =>
			! ( error instanceof SupportInteractionNotFoundError ) && failureCount < 3,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		enabled: !! interactionId,
		staleTime: 1000 * 10, // 10 seconds,
	} );

	return query;
};
