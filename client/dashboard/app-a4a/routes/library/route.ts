import { agencyEnablementResourcesQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/library` – guides, articles, and training for agencies
export const learnRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_learn' },
	head: () => ( {
		meta: [
			{
				title: __( 'Library' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'library',
	// The view's search, plus the resource whose details are open. The library
	// reveals more results in place rather than paging, so there's no page.
	validateSearch: ( search: Record< string, unknown > ): { search?: string; resource?: number } => {
		const resource = Number( search.resource );
		return {
			search: typeof search.search === 'string' ? search.search : undefined,
			resource: Number.isInteger( resource ) && resource > 0 ? resource : undefined,
		};
	},
	loader: () => queryClient.ensureQueryData( agencyEnablementResourcesQuery() ),
} ).lazy( () =>
	import( '../../../agency/resources/learn' ).then( ( d ) =>
		createLazyRoute( 'resources-learn' )( {
			component: d.default,
		} )
	)
);
