import {
	domainQuery,
	mailboxAccountsQuery,
	siteByIdQuery,
	queryClient,
	purchaseQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute, lazyRouteComponent, Outlet } from '@tanstack/react-router';
import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { rootRoute } from '../../../../app/router/root';
import {
	DomainPermissionError,
	checkDomainNameServersPermissions,
	checkDomainTransferPermissions,
	checkDomainContactInfoPermissions,
	checkDomainDnsRecordsPermissions,
	checkDomainContactVerificationPermissions,
	checkDomainNotPendingRegistration,
} from '../../../../utils/domain-permissions';

// Domain management root route
export const domainRoute = createRoute( {
	head: ( { params } ) => ( {
		meta: [
			{
				title: params.domainName,
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'domains/$domainName',
	errorComponent: lazyRouteComponent( () => import( './error' ) ),
	// The checks run in `beforeLoad` because it runs on every navigation. The loader of a route
	// that stays matched doesn't run again when moving between its sub-routes.
	beforeLoad: async ( { params: { domainName }, location, cause } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		const isNameServersSubRoute = location.pathname.includes( '/name-servers' );
		const isTransferSubRoute = location.pathname.includes( '/transfer' );
		const isContactInfoSubRoute = location.pathname.includes( '/contact-info' );
		const isDnsSubRoute = location.pathname.includes( '/dns' );
		const isContactVerificationSubRoute = location.pathname.includes( '/contact-verification' );
		const isForwardingSubRoute = location.pathname.includes( '/forwarding' );
		const isSecuritySubRoute = location.pathname.includes( '/security' );
		const isGlueRecordsSubRoute = location.pathname.includes( '/glue-records' );

		// For generic sub-routes permissions checks,
		// throw error and handle it with the global error boundary
		if ( isNameServersSubRoute ) {
			checkDomainNameServersPermissions( domain );
		}

		if ( isTransferSubRoute ) {
			try {
				checkDomainTransferPermissions( domain );
			} catch ( error ) {
				if ( cause !== 'preload' ) {
					dispatch( noticesStore ).createWarningNotice(
						// Snackbars render plain text, so drop the {{strong}} interpolation markup.
						error instanceof DomainPermissionError
							? error.message.replace( /{{\/?strong}}/g, '' )
							: __( 'You do not have permission to transfer this domain.' ),
						// A fixed id replaces the previous notice instead of stacking one per click.
						{ type: 'snackbar', id: 'domain-transfer-permission' }
					);
				}
				throw dashboardRedirect( {
					to: '/domains/$domainName',
					params: { domainName },
					search: location.search,
				} );
			}
		}

		if ( isContactInfoSubRoute ) {
			checkDomainContactInfoPermissions( domain );
		}

		if ( isDnsSubRoute ) {
			checkDomainDnsRecordsPermissions( domain );
		}

		if ( isContactVerificationSubRoute ) {
			checkDomainContactVerificationPermissions( domain );
		}

		if ( isForwardingSubRoute || isSecuritySubRoute || isGlueRecordsSubRoute ) {
			checkDomainNotPendingRegistration( domain );
		}
	},
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainQuery( domainName ) ),
	component: Outlet,
} );

export const domainOverviewRoute = createRoute( {
	getParentRoute: () => domainRoute,
	path: '/',
	loader: async ( { params: { domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		queryClient.prefetchQuery( siteByIdQuery( domain.blog_id ) );
		queryClient.prefetchQuery( mailboxAccountsQuery( domain.blog_id, domain.domain ) );

		// The purchase can be forbidden as the domain owner may not be the current user.
		if ( domain.subscription_id ) {
			queryClient.prefetchQuery( purchaseQuery( parseInt( domain.subscription_id, 10 ) ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-overview' )( {
			component: d.default,
		} )
	)
);
