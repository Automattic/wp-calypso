import { DomainSubtype, DomainTransferStatus } from '@automattic/api-core';
import {
	domainDiagnosticsQuery,
	domainQuery,
	domainDnsQuery,
	domainForwardingQuery,
	domainGlueRecordsQuery,
	domainNameServersQuery,
	domainsQuery,
	sitesQuery,
	sslDetailsQuery,
	mailboxAccountsQuery,
	siteByIdQuery,
	queryClient,
	domainTransferRequestQuery,
	domainWhoisQuery,
	domainConnectionSetupInfoQuery,
	rawUserPreferencesQuery,
	domainAvailabilityQuery,
	domainInboundTransferStatusQuery,
	purchaseQuery,
	siteUsersWpcomQuery,
	smsCountryCodesQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { translationExists } from '@automattic/i18n-utils';
import {
	createRoute,
	createLazyRoute,
	notFound,
	lazyRouteComponent,
	Outlet,
} from '@tanstack/react-router';
import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import {
	DomainPermissionError,
	checkDomainNameServersPermissions,
	checkDomainTransferPermissions,
	checkDomainContactInfoPermissions,
	checkDomainDnsRecordsPermissions,
	checkDomainContactVerificationPermissions,
	checkDomainNotPendingRegistration,
} from '../../utils/domain-permissions';
import { queryParamToArray } from '../../utils/url';
import { dashboardRedirect } from './redirect';
import { rootRoute } from './root';

const domainsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domains' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'domains',
} );

// Standalone domains route - requires rootRoute
export const domainsIndexRoute = createRoute( {
	getParentRoute: () => domainsRoute,
	path: '/',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( domainsQuery() ),
			queryClient.ensureQueryData( sitesQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains' ).then( ( d ) =>
		createLazyRoute( 'domains' )( {
			component: d.default,
		} )
	)
);

export const domainsContactInfoRoute = createRoute( {
	getParentRoute: () => domainsRoute,
	head: () => ( {
		meta: [
			{
				title: __( 'Domain contact details' ),
			},
		],
	} ),
	path: 'contact-info',
	beforeLoad: async ( { search } ) => {
		const selected = queryParamToArray( ( search as { selected: unknown } ).selected );

		if ( selected.length === 0 ) {
			throw dashboardRedirect( { to: '/domains' } );
		}
	},
	loaderDeps: ( { search } ) => {
		return {
			selectedDomains: queryParamToArray( ( search as { selected: unknown } ).selected ),
		};
	},
	loader: async ( { deps: { selectedDomains } } ) => {
		const [ domainDetails, whoisData ] = await Promise.all( [
			Promise.all(
				selectedDomains.map( ( domain ) => queryClient.ensureQueryData( domainQuery( domain ) ) )
			),
			Promise.all(
				selectedDomains.map( ( domain ) =>
					queryClient.ensureQueryData( domainWhoisQuery( domain ) )
				)
			),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
		return { domainDetails, whoisData };
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/contact-info' ).then( ( d ) =>
		createLazyRoute( 'domains-contact-info' )( {
			component: d.default,
		} )
	)
);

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
	errorComponent: lazyRouteComponent(
		() => import( '../../app-dotcom/routes/domains/domain/error' )
	),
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
	import( '../../app-dotcom/routes/domains/domain' ).then( ( d ) =>
		createLazyRoute( 'domain-overview' )( {
			component: d.default,
		} )
	)
);

// Domain DNS routes
export const domainDnsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'DNS records' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'dns',
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainDnsQuery( domainName ) ),
} );

export const domainDnsIndexRoute = createRoute( {
	getParentRoute: () => domainDnsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/dns' ).then( ( d ) =>
		createLazyRoute( 'domain-dns' )( {
			component: d.default,
		} )
	)
);

export const domainDnsAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add a new DNS record' ),
			},
		],
	} ),
	getParentRoute: () => domainDnsRoute,
	path: 'add',
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/dns/add' ).then( ( d ) =>
		createLazyRoute( 'domain-dns-add' )( {
			component: d.default,
		} )
	)
);

export const domainDnsEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit DNS record' ),
			},
		],
	} ),
	getParentRoute: () => domainDnsRoute,
	path: 'edit',
	beforeLoad: async ( { params: { domainName }, search } ) => {
		// If the provided recordId doesn't exist, redirect to the DNS overview page
		const { recordId } = search as { recordId: string | undefined };
		const dnsRecords = await queryClient.ensureQueryData( domainDnsQuery( domainName ) );
		const record = dnsRecords?.records.find( ( record ) => record.id === recordId );
		if ( ! record ) {
			throw dashboardRedirect( { to: '/domains/$domainName/dns', params: { domainName } } );
		}
	},
	loader: ( { params: { domainName } } ) => {
		return queryClient.ensureQueryData( domainDnsQuery( domainName ) );
	},
	validateSearch: ( search ): { recordId: string | undefined } => {
		// Ensure we have a recordId query parameter
		return {
			recordId: typeof search.recordId === 'string' ? search.recordId : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/dns/edit' ).then( ( d ) =>
		createLazyRoute( 'domain-dns-edit' )( {
			component: d.default,
		} )
	)
);

export const domainDiagnosticsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Diagnostics' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'diagnostics',
	loader: ( { params: { domainName } } ) => {
		return queryClient.ensureQueryData( domainDiagnosticsQuery( domainName ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/diagnostics' ).then( ( d ) =>
		createLazyRoute( 'domain-diagnostics' )( {
			component: d.default,
		} )
	)
);

// Domain forwarding routes
export const domainForwardingRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domain forwarding' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'forwarding',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainForwardingQuery( domainName ) ),
		] );
	},
} );

export const domainForwardingIndexRoute = createRoute( {
	getParentRoute: () => domainForwardingRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/forwarding' ).then( ( d ) =>
		createLazyRoute( 'domain-forwarding' )( {
			component: d.default,
		} )
	)
);

export const domainForwardingAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add forwarding' ),
			},
		],
	} ),
	getParentRoute: () => domainForwardingRoute,
	path: 'add',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainForwardingQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/forwarding/add' ).then( ( d ) =>
		createLazyRoute( 'domain-forwarding-add' )( {
			component: d.default,
		} )
	)
);

export const domainForwardingEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit domain forwarding' ),
			},
		],
	} ),
	getParentRoute: () => domainForwardingRoute,
	path: 'edit/$forwardingId',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainForwardingQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/forwarding/edit/forwarding' ).then( ( d ) =>
		createLazyRoute( 'domain-forwarding-edit' )( {
			component: d.default,
		} )
	)
);

export const domainContactInfoRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: translationExists( 'Contact details & privacy' )
					? __( 'Contact details & privacy' )
					: __( 'Contact details' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'contact-info',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainWhoisQuery( domainName ) ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
	component: lazyRouteComponent(
		() => import( '../../app-dotcom/routes/domains/domain/contact-info' )
	),
	errorComponent: lazyRouteComponent(
		() => import( '../../app-dotcom/routes/domains/domain/contact-info/error' )
	),
} );

export const domainContactVerificationRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Contact verification' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'contact-verification',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainWhoisQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/contact-verification' ).then( ( d ) =>
		createLazyRoute( 'domain-contact-verification' )( {
			component: d.default,
		} )
	)
);

export const domainNameServersRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Name servers' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'name-servers',
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainNameServersQuery( domainName ) ),
	component: lazyRouteComponent(
		() => import( '../../app-dotcom/routes/domains/domain/name-servers' )
	),
	errorComponent: lazyRouteComponent(
		() => import( '../../app-dotcom/routes/domains/domain/name-servers/error' )
	),
} );

export const domainGlueRecordsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Glue records' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'glue-records',
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainGlueRecordsQuery( domainName ) ),
	component: Outlet,
	errorComponent: lazyRouteComponent(
		() => import( '../../app-dotcom/routes/domains/domain/glue-records/error' )
	),
} );

export const domainGlueRecordsIndexRoute = createRoute( {
	getParentRoute: () => domainGlueRecordsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/glue-records' ).then( ( d ) =>
		createLazyRoute( 'domain-glue-records' )( {
			component: d.default,
		} )
	)
);

export const domainGlueRecordsAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add glue record' ),
			},
		],
	} ),
	getParentRoute: () => domainGlueRecordsRoute,
	path: 'add',
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/glue-records/add' ).then( ( d ) =>
		createLazyRoute( 'domain-glue-records-add' )( {
			component: d.default,
		} )
	)
);

export const domainGlueRecordsEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit glue record' ),
			},
		],
	} ),
	getParentRoute: () => domainGlueRecordsRoute,
	path: 'edit/$nameServer',
	beforeLoad: async ( { params: { domainName, nameServer } } ) => {
		const glueRecordsData = await queryClient.ensureQueryData(
			domainGlueRecordsQuery( domainName )
		);
		const glueRecord = glueRecordsData.find(
			( glueRecord ) => glueRecord.nameserver === nameServer
		);

		if ( ! glueRecord ) {
			throw notFound();
		}
	},
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainGlueRecordsQuery( domainName ) ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/glue-records/edit/name-server' ).then( ( d ) =>
		createLazyRoute( 'domain-glue-records-edit' )( {
			component: d.default,
		} )
	)
);

export const domainSecurityRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Security' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'security',
	loader: ( { params: { domainName } } ) => {
		return queryClient.ensureQueryData( sslDetailsQuery( domainName ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/security' ).then( ( d ) =>
		createLazyRoute( 'domain-security' )( {
			component: d.default,
		} )
	)
);

export const domainTransferSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domain transfer setup' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'domain-transfer-setup',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainAvailabilityQuery( domainName ) ),
			queryClient.ensureQueryData( domainInboundTransferStatusQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	config.isEnabled( 'domain-transfer-redesign' )
		? import( '../../app-dotcom/routes/domains/domain/domain-transfer-setup' ).then( ( d ) =>
				createLazyRoute( 'domain-transfer-setup' )( {
					component: d.default,
				} )
			)
		: import( '../../app-dotcom/routes/domains/domain/domain-transfer-setup/legacy' ).then( ( d ) =>
				createLazyRoute( 'domain-transfer-setup' )( {
					component: d.default,
				} )
			)
);

export const domainTransferRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'transfer',
} );

export const domainTransferIndexRoute = createRoute( {
	getParentRoute: () => domainTransferRoute,
	path: '/',
	loader: async ( { params: { domainName }, location } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		const isInboundTransfer = domain.subtype.id === DomainSubtype.DOMAIN_TRANSFER;

		if ( ! isInboundTransfer ) {
			return;
		}

		if ( domain.transfer_status === DomainTransferStatus.PENDING_START ) {
			if ( ! domain.last_transfer_error ) {
				throw dashboardRedirect( {
					to: domainTransferSetupRoute.fullPath,
					params: { domainName },
					search: location.search,
				} );
			}
			// If there was a transfer error, the user should see the transfer failed page
			return domain;
		}

		if (
			DomainTransferStatus.PENDING_REGISTRY !== domain.transfer_status &&
			DomainTransferStatus.CANCELLED !== domain.transfer_status
		) {
			throw dashboardRedirect( {
				to: domainOverviewRoute.fullPath,
				params: { domainName },
				search: location.search,
			} );
		}

		return domain;
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/transfer' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer' )( {
			component: d.default,
		} )
	)
);

export const domainTransferToAnyUserRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer to another user' ),
			},
		],
	} ),
	getParentRoute: () => domainTransferRoute,
	path: 'any-user',
	loader: async ( { params: { domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		await queryClient.ensureQueryData( domainTransferRequestQuery( domainName, domain.blog_id ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/transfer/any-user' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer-to-any-user' )( {
			component: d.default,
		} )
	)
);

export const domainTransferToOtherUserRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer to another user' ),
			},
		],
	} ),
	getParentRoute: () => domainTransferRoute,
	path: 'other-user',
	loader: async ( { params: { domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		await Promise.all( [
			queryClient.ensureQueryData( domainTransferRequestQuery( domainName, domain.blog_id ) ),
			queryClient.ensureQueryData( siteUsersWpcomQuery( domain.blog_id, 'administrator' ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/transfer/other-user' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer-to-other-user' )( {
			component: d.default,
		} )
	)
);

export const domainTransferToOtherSiteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Attach to another site' ),
			},
		],
	} ),
	getParentRoute: () => domainTransferRoute,
	path: 'other-site',
	loader: async ( { params: { domainName } } ) => {
		return queryClient.ensureQueryData( domainQuery( domainName ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/transfer/other-site' ).then( ( d ) =>
		createLazyRoute( 'domain-transfer-to-other-site' )( {
			component: d.default,
		} )
	)
);

export const domainConnectionSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domain connection setup' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'domain-connection-setup',
	loader: async ( { params: { domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		await queryClient.ensureQueryData(
			domainConnectionSetupInfoQuery(
				domainName,
				domain.blog_id,
				`${ location.origin + location.pathname }?step=dc_return`
			)
		);
	},
	validateSearch: ( search ): { error?: string; error_description?: string; step?: string } => {
		// Validate query parameters for Domain Connect flow
		return {
			error: typeof search.error === 'string' ? search.error : undefined,
			error_description:
				typeof search.error_description === 'string' ? search.error_description : undefined,
			step: typeof search.step === 'string' ? search.step : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/domains/domain/domain-connection-setup' ).then( ( d ) =>
		createLazyRoute( 'domain-connection-setup' )( {
			component: d.default,
		} )
	)
);

export const createDomainsRoutes = () => {
	return [
		domainsRoute.addChildren( [ domainsIndexRoute, domainsContactInfoRoute ] ),
		domainRoute.addChildren( [
			domainOverviewRoute,
			domainDnsRoute.addChildren( [ domainDnsIndexRoute, domainDnsAddRoute, domainDnsEditRoute ] ),
			domainDiagnosticsRoute,
			domainConnectionSetupRoute,
			domainTransferSetupRoute,
			domainForwardingRoute.addChildren( [
				domainForwardingIndexRoute,
				domainForwardingAddRoute,
				domainForwardingEditRoute,
			] ),
			domainContactInfoRoute,
			domainContactVerificationRoute,
			domainNameServersRoute,
			domainGlueRecordsRoute.addChildren( [
				domainGlueRecordsIndexRoute,
				domainGlueRecordsAddRoute,
				domainGlueRecordsEditRoute,
			] ),
			domainTransferRoute.addChildren( [
				domainTransferIndexRoute,
				domainTransferToAnyUserRoute,
				domainTransferToOtherUserRoute,
				domainTransferToOtherSiteRoute,
			] ),
			domainSecurityRoute,
		] ),
	];
};
