import { skipHomeLayoutView } from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import type { HomeLayoutSkipParams } from '@automattic/api-core';

/** Skips a view or dismisses a card of My Home's layout, for every surface that reads it. */
export const siteHomeLayoutSkipMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-home-layout-skip' },
		mutationFn: ( params: HomeLayoutSkipParams ) => skipHomeLayoutView( siteId, params ),
	} );
