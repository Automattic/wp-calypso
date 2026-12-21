import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { emailsRoute } from '../route';

// Redirects /emails/:domain to the mailboxes list filtered by that domain.
export const emailsDomainRedirectRoute = createRoute( {
	getParentRoute: () => emailsRoute,
	path: '$domain',
	beforeLoad: ( { params: { domain } } ) => {
		throw dashboardRedirect( {
			to: emailsRoute.fullPath,
			search: { domainName: domain },
		} );
	},
} );
