import { skipHomeLayoutView } from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';

export const siteHomeLayoutSkipMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-home-layout-skip' },
		mutationFn: ( view: string ) => skipHomeLayoutView( siteId, view ),
	} );
