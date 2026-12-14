import { queryClient, twoStepAuthAppSetupQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { getAppSetupTitle } from '../../../../../../account/two-step-auth/utils/setup-titles';
import { securityTwoStepAuthRoute } from '../route';

export const securityTwoStepAuthAppRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getAppSetupTitle(),
			},
		],
	} ),
	getParentRoute: () => securityTwoStepAuthRoute,
	path: '/app',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( twoStepAuthAppSetupQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-app' )( {
			component: d.default,
		} )
	)
);
