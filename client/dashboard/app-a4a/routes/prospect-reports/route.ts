import { createRoute, createLazyRoute } from '@tanstack/react-router';
import {
	getFeatureName as getAmplifyFeatureName,
	NEW_REPORT_ACTION as AMPLIFY_NEW_REPORT_ACTION,
} from '../../../agency/amplify/constants';
import { agencyRoute } from '../route';

// `/prospect-reports` – prospect-site analyses and reports.
export const agencyAmplifyRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_amplify' },
	head: () => ( { meta: [ { title: getAmplifyFeatureName() } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'prospect-reports',
	// `?action=new-report` opens the New report modal, e.g. from the Tiers page.
	validateSearch: ( search ): { action?: typeof AMPLIFY_NEW_REPORT_ACTION } => ( {
		action: search.action === AMPLIFY_NEW_REPORT_ACTION ? AMPLIFY_NEW_REPORT_ACTION : undefined,
	} ),
} );

export const agencyAmplifyOverviewRoute = createRoute( {
	getParentRoute: () => agencyAmplifyRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../agency/amplify' ).then( ( d ) =>
		createLazyRoute( 'agency-amplify' )( { component: d.default } )
	)
);
