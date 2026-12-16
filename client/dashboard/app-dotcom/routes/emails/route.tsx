import { DomainSubtype, isWpError } from '@automattic/api-core';
import {
	domainQuery,
	domainsQuery,
	queryClient,
	rawUserPreferencesQuery,
	titanDkimStatusQuery,
	userMailboxesQuery,
	userPurchasesQuery,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute, Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../app/router/redirect';
import { rootRoute } from '../../../app/router/root';
import { hasSuspendedAccount } from '../../../emails/email-list/utils/has-suspended-account';
import { hasTitanAccount } from '../../../emails/email-list/utils/has-titan-account';

export const emailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Emails' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'emails',
	component: () => <Outlet />,
	validateSearch: ( search ): { domainName: string | undefined } => {
		return {
			domainName: typeof search.domainName === 'string' ? search.domainName : undefined,
		};
	},
} );

export const emailsIndexRoute = createRoute( {
	getParentRoute: () => emailsRoute,
	path: '/',
	loader: async () => {
		const [ accounts ] = await Promise.all( [
			queryClient.ensureQueryData( userMailboxesQuery() ),
			queryClient.ensureQueryData( domainsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
		// Settles the DKIM notice before first paint. `prefetchQuery` ignores a failed request,
		// which leaves the page without the notice.
		if ( hasTitanAccount( accounts ) ) {
			await queryClient.prefetchQuery( titanDkimStatusQuery() );
		}
		// Tells an expired mailbox from one suspended for another reason.
		if ( hasSuspendedAccount( accounts ) ) {
			await queryClient.prefetchQuery( userPurchasesQuery() );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-index' )( {
			component: d.default,
		} )
	)
);

export const redirectIfInvalidDomain = async ( domainName: string ) => {
	let domain;
	try {
		domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
	} catch ( error ) {
		const supportedErrors = [
			[ 400, 'invalid_domain' ],
			[ 403, 'authorization_required' ],
		];
		if (
			isWpError( error ) &&
			supportedErrors.some(
				( [ code, errorType ] ) => error.statusCode === code && error.error === errorType
			)
		) {
			throw dashboardRedirect( {
				to: emailsRoute.fullPath,
				search: {
					domainName,
				},
			} );
		}
	}

	// These can't have email, so the API returns no email subscription data for them.
	if (
		domain?.subtype.id === DomainSubtype.SITE_REDIRECT ||
		domain?.subtype.id === DomainSubtype.DEFAULT_ADDRESS
	) {
		throw dashboardRedirect( { to: emailsRoute.fullPath } );
	}
};
