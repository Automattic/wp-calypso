import { queryClient, smsCountryCodesQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { getSMSSetupTitle } from '../../../../../../account/two-step-auth/utils/setup-titles';
import { securityTwoStepAuthRoute } from '../route';

export const securityTwoStepAuthSMSRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getSMSSetupTitle(),
			},
		],
	} ),
	getParentRoute: () => securityTwoStepAuthRoute,
	path: '/sms',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-sms' )( {
			component: d.default,
		} )
	)
);
