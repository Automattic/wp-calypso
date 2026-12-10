import { isWpError } from '@automattic/api-core';
import {
	accountRecoveryQuery,
	allowedPaymentMethodsQuery,
	connectedApplicationsQuery,
	countryListQuery,
	domainQuery,
	geoLocationQuery,
	isAutomatticianQuery,
	legacyContactQuery,
	legacyContactsQuery,
	monetizeSubscriptionsQuery,
	plansQuery,
	productsQuery,
	purchaseCancelFeaturesQuery,
	purchaseQuery,
	queryClient,
	rawUserPreferencesQuery,
	readTeamsQuery,
	receiptQuery,
	siteBySlugQuery,
	siteFeaturesQuery,
	siteMediaStorageQuery,
	sitePurchasesQuery,
	sitesQuery,
	smsCountryCodesQuery,
	sshKeysQuery,
	twoStepAuthAppSetupQuery,
	userNotificationsDevicesQuery,
	userNotificationsSettingsQuery,
	userPaymentMethodsQuery,
	userPurchasesQuery,
	userReceiptsQuery,
	userSettingsQuery,
	userTaxDetailsQuery,
	userTransferredPurchasesQuery,
	wpcomGiftQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { localizeUrl } from '@automattic/i18n-utils';
import { createRoute, createLazyRoute, notFound, Outlet } from '@tanstack/react-router';
import { __, _x } from '@wordpress/i18n';
import { getAppSetupTitle, getSMSSetupTitle } from '../../account/two-step-auth/utils/setup-titles';
import { getMonetizeSubscriptionsPageTitle } from '../../billing/memberships/utils';
import {
	SITE_ACTION_TITLES,
	getEligiblePurchases,
	isSiteAction,
	type SiteAction,
} from '../../billing/site-level-actions/constants';
import { isDashboardBackport } from '../../utils/is-dashboard-backport';
import {
	getTitleForDisplay,
	getPurchaseCancellationFlowType,
	getDisplayVariant,
	getRenewUrlForPurchases,
	hasQueryableSite,
	isDotcomPlan,
	isGiftedPlanPurchase,
	CANCEL_FLOW_TYPE,
	type CancelIntent,
} from '../../utils/purchase';
import { dashboardRedirect, redirectIfTwoStepReauthRequired } from './redirect';
import { rootRoute } from './root';
import type { AppConfig } from '../context';
import type { SnackbarBackTo } from '../snackbar-back-button';
import type { Purchase } from '@automattic/api-core';
import type { AnyRoute } from '@tanstack/react-router';

type DomainBackTo = Extract< SnackbarBackTo, 'site-overview' | 'site-domains' >;

export const meRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'me',
	loader: () => queryClient.ensureQueryData( userSettingsQuery() ),
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'enter' ) {
			await redirectIfTwoStepReauthRequired();
		}
	},
	component: Outlet,
} );

export const meIndexRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: '/',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/account' } );
	},
} );

export const accountRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'account',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/account' ).then( ( d ) =>
		createLazyRoute( 'account' )( {
			component: d.default,
		} )
	)
);

export const preferencesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Preferences' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'preferences',
} );

export const preferencesIndexRoute = createRoute( {
	getParentRoute: () => preferencesRoute,
	path: '/',
	loader: async ( { context } ) => {
		if ( context.config.supports.reader ) {
			queryClient.prefetchQuery( readTeamsQuery() );
		}
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences' ).then( ( d ) =>
		createLazyRoute( 'preferences' )( {
			component: d.default,
		} )
	)
);

export const billingRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Billing' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'billing',
} );

export const billingIndexRoute = createRoute( {
	getParentRoute: () => billingRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing' ).then( ( d ) =>
		createLazyRoute( 'billing' )( {
			component: d.default,
		} )
	)
);

export const billingHistoryRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Billing history' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: '/history',
} );

export const billingHistoryIndexRoute = createRoute( {
	getParentRoute: () => billingHistoryRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( userReceiptsQuery() );
		queryClient.prefetchQuery( sitesQuery() );
	},
	validateSearch: (
		search
	): {
		page?: number;
		search?: string;
		site?: number;
	} => {
		return {
			page: typeof search.page === 'number' ? search.page : undefined,
			search: typeof search.search === 'string' ? search.search : undefined,
			site: typeof search.site === 'number' ? search.site : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/history' ).then( ( d ) =>
		createLazyRoute( 'billing-history' )( {
			component: d.default,
		} )
	)
);

export const receiptRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Receipt' ),
			},
		],
	} ),
	getParentRoute: () => billingHistoryRoute,
	loader: async ( { params: { receiptId } } ) => {
		if ( ! /^[1-9]\d*$/.test( receiptId ) ) {
			throw dashboardRedirect( { to: billingHistoryRoute.fullPath, replace: true } );
		}
		await Promise.all( [
			queryClient.ensureQueryData( receiptQuery( parseInt( receiptId ) ) ).catch( ( error ) => {
				if ( isWpError( error ) && error.statusCode === 404 ) {
					throw notFound();
				}
				throw error;
			} ),
			queryClient.ensureQueryData( userReceiptsQuery() ),
			queryClient.ensureQueryData( userTaxDetailsQuery() ),
			queryClient.ensureQueryData( countryListQuery() ),
		] );
	},
	path: '$receiptId',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/history/receipt' ).then( ( d ) =>
		createLazyRoute( 'billing-history-receipt' )( {
			component: d.default,
		} )
	)
);

export const purchasesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Active upgrades' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: '/purchases',
} );

export const purchasesIndexRoute = createRoute( {
	getParentRoute: () => purchasesRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( userPurchasesQuery() );
		queryClient.prefetchQuery( userTransferredPurchasesQuery() );
		queryClient.prefetchQuery( userPaymentMethodsQuery( {} ) );
		queryClient.prefetchQuery( sitesQuery() );
	},
	validateSearch: (
		search
	): {
		page?: number;
		search?: string;
		site?: number;
		renewalPayment?: 'failed';
		removed?: string;
		removedDomain?: string;
		removedId?: number;
	} => {
		return {
			page: typeof search.page === 'number' ? search.page : undefined,
			search: typeof search.search === 'string' ? search.search : undefined,
			site: typeof search.site === 'number' ? search.site : undefined,
			renewalPayment: search.renewalPayment === 'failed' ? 'failed' : undefined,
			removed: typeof search.removed === 'string' ? search.removed : undefined,
			removedDomain: typeof search.removedDomain === 'string' ? search.removedDomain : undefined,
			removedId: typeof search.removedId === 'number' ? search.removedId : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/purchases' ).then( ( d ) =>
		createLazyRoute( 'purchases' )( {
			component: d.default,
		} )
	)
);

export const purchaseSettingsRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { purchase: Purchase } } ) => ( {
		meta: [
			{
				title: loaderData && getTitleForDisplay( loaderData.purchase ),
			},
		],
	} ),
	getParentRoute: () => purchasesRoute,
	beforeLoad: async ( { location, params } ) => {
		if (
			! /\/(payment-method\/change|move|cancel|site-actions\/[^/]+)\/?$/.test( location.pathname )
		) {
			return;
		}
		const purchase = await queryClient
			.ensureQueryData( purchaseQuery( parseInt( params.purchaseId ) ) )
			.catch( () => undefined );
		if ( purchase && isGiftedPlanPurchase( purchase ) ) {
			throw dashboardRedirect( {
				to: purchaseSettingsRoute.fullPath,
				params,
				replace: true,
			} );
		}
	},
	loader: async ( { params: { purchaseId } } ) => {
		const purchase = await queryClient.ensureQueryData( purchaseQuery( parseInt( purchaseId ) ) );
		return {
			purchase,
		};
	},
	path: '$purchaseId',
	validateSearch: (
		search
	): {
		refunded?: true;
		upgraded?: true;
		cancelled?: true;
		downgraded?: true;
		plan_changed?: true;
		delayed_downgrade_scheduled?: true;
		intent?: 'auto-renew';
	} => {
		const isRefunded = search.refunded === true || search.refunded === 'true';
		const isUpgraded = search.upgraded === true || search.upgraded === 'true';
		const isCancelled = search.cancelled === true || search.cancelled === 'true';
		const isDowngraded = search.downgraded === true || search.downgraded === 'true';
		const isPlanChanged = search.plan_changed === true || search.plan_changed === 'true';
		const isDelayedDowngradeScheduled =
			search.delayed_downgrade_scheduled === true || search.delayed_downgrade_scheduled === 'true';
		const intent = search.intent === 'auto-renew' ? ( 'auto-renew' as const ) : undefined;
		return {
			...( isRefunded ? { refunded: true } : {} ),
			...( isUpgraded ? { upgraded: true } : {} ),
			...( isCancelled ? { cancelled: true } : {} ),
			...( isDowngraded ? { downgraded: true } : {} ),
			...( isPlanChanged ? { plan_changed: true } : {} ),
			...( isDelayedDowngradeScheduled ? { delayed_downgrade_scheduled: true } : {} ),
			...( intent ? { intent } : {} ),
		};
	},
} );

export const purchaseSettingsIndexRoute = createRoute( {
	getParentRoute: () => purchaseSettingsRoute,
	path: '/',
	loader: async ( { params: { purchaseId } } ) => {
		const purchase = await queryClient.ensureQueryData( purchaseQuery( parseInt( purchaseId ) ) );

		if ( isGiftedPlanPurchase( purchase ) ) {
			await queryClient.ensureQueryData( wpcomGiftQuery( purchase.blog_id ) ).catch( () => {} );
			return;
		}

		// Preload site and storage data for wpcom plans
		if ( purchase.site_slug && purchase.blog_id && ! purchase.is_attached_to_holding_site ) {
			await Promise.all( [
				queryClient.ensureQueryData( siteBySlugQuery( purchase.site_slug ) ).catch( () => {
					// Some sites cannot be reached; like disconnected Jetpack sites. We can safely ignore those.
				} ),
				isDotcomPlan( purchase )
					? queryClient.ensureQueryData( siteMediaStorageQuery( purchase.blog_id ) ).catch( () => {
							// Error gets logged at ErrorBoundary.
						} )
					: undefined,
			] );
		}

		// Preload domain data to avoid layout shift for the "Attach to a site" card
		if ( purchase.meta && purchase.is_domain ) {
			await queryClient.ensureQueryData( domainQuery( purchase.meta ) ).catch( () => {} );
		}

		// Jetpack upgrades go through the store only once Pro is known to be on sale.
		if ( purchase.is_jetpack_plan_or_product ) {
			queryClient.prefetchQuery( productsQuery() );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/purchases/purchase' ).then( ( d ) =>
		createLazyRoute( 'purchases-purchase-settings' )( {
			component: d.default,
		} )
	)
);

export const changePaymentMethodRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Update payment method' ),
			},
		],
	} ),
	getParentRoute: () => purchaseSettingsRoute,
	path: 'payment-method/change',
	loader: () => {
		queryClient.prefetchQuery( allowedPaymentMethodsQuery() );
		queryClient.prefetchQuery( userPaymentMethodsQuery( { type: 'card' } ) );
	},
	validateSearch: ( search ): { redirect_to?: string } => {
		return {
			redirect_to: typeof search.redirect_to === 'string' ? search.redirect_to : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change' ).then(
		( d ) =>
			createLazyRoute( 'purchases-purchase-settings-change-payment-method' )( {
				component: d.default,
			} )
	)
);

export const movePurchaseRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				// translators: Moving a subscription, such as a plan or domain, to a different site.
				title: _x( 'Move to another site', 'subscription site transfer' ),
			},
		],
	} ),
	getParentRoute: () => purchaseSettingsRoute,
	path: 'move',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/purchases/purchase/move' ).then( ( d ) =>
		createLazyRoute( 'purchases-purchase-settings-move' )( {
			component: d.default,
		} )
	)
);

export const paymentMethodsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Payment methods' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: 'payment-methods',
} );

export const paymentMethodsIndexRoute = createRoute( {
	getParentRoute: () => paymentMethodsRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery(
			userPaymentMethodsQuery( {
				expired: true,
			} )
		);
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/payment-methods' ).then( ( d ) =>
		createLazyRoute( 'payment-methods' )( {
			component: d.default,
		} )
	)
);

export const addPaymentMethodRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add payment method' ),
			},
		],
	} ),
	getParentRoute: () => paymentMethodsRoute,
	path: 'add',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/payment-methods/add' ).then( ( d ) =>
		createLazyRoute( 'purchases-purchase-settings-add-payment-method' )( {
			component: d.default,
		} )
	)
);

export const cancelPurchaseRoute = createRoute( {
	head: ( {
		loaderData,
	}: {
		loaderData?: {
			purchase?: Purchase;
			intent?: CancelIntent;
		};
	} ) => {
		// URL intent is authoritative; when absent, fall back to the flow-type
		// heuristic on the loaded purchase. Delegates to `getDisplayVariant` so
		// the tab title tracks the same cancel/remove decision the screen uses.
		const { purchase, intent = null } = loaderData ?? {};
		const flowType = purchase
			? getPurchaseCancellationFlowType( purchase )
			: CANCEL_FLOW_TYPE.CANCEL_AUTORENEW;
		const title =
			getDisplayVariant( intent, flowType ) === 'remove' ? __( 'Remove' ) : __( 'Cancel' );
		return {
			meta: [ { title } ],
		};
	},
	getParentRoute: () => purchaseSettingsRoute,
	path: 'cancel',
	validateSearch: (
		search
	): {
		intent?: CancelIntent;
		additionalPurchaseIds?: string;
		back_to?: 'domain';
		domain_back_to?: DomainBackTo;
	} => {
		return {
			...( search.back_to === 'domain' ? { back_to: search.back_to } : {} ),
			...( search.back_to === 'domain' &&
			( search.domain_back_to === 'site-overview' || search.domain_back_to === 'site-domains' )
				? { domain_back_to: search.domain_back_to }
				: {} ),
			...( search.intent === 'cancel' ||
			search.intent === 'remove' ||
			search.intent === 'auto-renew'
				? { intent: search.intent }
				: {} ),
			...( typeof search.additionalPurchaseIds === 'string'
				? { additionalPurchaseIds: search.additionalPurchaseIds }
				: {} ),
		};
	},
	loaderDeps: ( { search } ) => ( { intent: search.intent } ),
	loader: async ( { parentMatchPromise, deps: { intent } } ) => {
		const parentMatch = await parentMatchPromise;
		const purchase = parentMatch.loaderData?.purchase;
		if ( ! purchase ) {
			return { purchase: undefined, intent };
		}
		await Promise.all( [
			...( hasQueryableSite( purchase )
				? [
						// `hasQueryableSite` only rules out holding sites. The owner can also
						// have been removed from a real site — a disconnected Jetpack site, or a
						// deleted one — and those requests 403. Load the flow without this data
						// rather than failing the whole route (SHILL-1442).
						queryClient.ensureQueryData( sitePurchasesQuery( purchase.blog_id ) ).catch( () => {} ),
						queryClient.ensureQueryData( siteFeaturesQuery( purchase.blog_id ) ).catch( () => {} ),
					]
				: [] ),
			queryClient.ensureQueryData( productsQuery() ),
			queryClient.ensureQueryData( plansQuery() ),
			queryClient.ensureQueryData( purchaseCancelFeaturesQuery( purchase.ID ) ),
		] );
		return { purchase, intent };
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/purchases/purchase/cancel' ).then( ( d ) =>
		createLazyRoute( 'cancel-purchase' )( {
			component: d.default,
		} )
	)
);

export const siteActionsRoute = createRoute( {
	head: ( { params } ) => ( {
		meta: [
			{
				title: isSiteAction( params.action ) ? SITE_ACTION_TITLES[ params.action ] : '',
			},
		],
	} ),
	getParentRoute: () => purchaseSettingsRoute,
	path: 'site-actions/$action',
	parseParams: ( { action } ): { action: SiteAction } => ( {
		action: action as SiteAction,
	} ),
	stringifyParams: ( { action } ) => ( { action } ),
	beforeLoad: ( { params } ) => {
		if ( ! isSiteAction( params.action ) ) {
			throw dashboardRedirect( {
				to: purchaseSettingsRoute.fullPath,
				params: { purchaseId: params.purchaseId },
			} );
		}
	},
	loader: async ( { parentMatchPromise, params: { action } } ) => {
		const parentMatch = await parentMatchPromise;
		const purchase = parentMatch.loaderData?.purchase;
		if ( ! purchase ) {
			throw dashboardRedirect( { to: purchasesRoute.fullPath } );
		}

		const allPurchases = await queryClient.ensureQueryData( userPurchasesQuery() );
		const eligiblePurchases = getEligiblePurchases( allPurchases, purchase, action as SiteAction );

		if ( purchase.is_attached_to_holding_site || eligiblePurchases.length <= 1 ) {
			if ( action === 'renew' ) {
				throw dashboardRedirect( { href: getRenewUrlForPurchases( [ purchase ] ) } );
			}

			let intent: 'cancel' | 'remove' | 'auto-renew' = 'cancel';
			if ( action === 'remove' ) {
				intent = 'remove';
			} else if ( action === 'auto-renew' ) {
				intent = 'auto-renew';
			}
			throw dashboardRedirect( {
				to: cancelPurchaseRoute.fullPath,
				params: { purchaseId: String( purchase.ID ) },
				search: { intent },
			} );
		}

		return { action };
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/purchases/purchase/site-actions/action' ).then(
		( d ) => createLazyRoute( 'site-level-actions' )( { component: d.default } )
	)
);

export const monetizeSubscriptionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getMonetizeSubscriptionsPageTitle(),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: 'monetize-subscriptions',
} );

export const monetizeSubscriptionsIndexRoute = createRoute( {
	getParentRoute: () => monetizeSubscriptionsRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( monetizeSubscriptionsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/monetize-subscriptions' ).then( ( d ) =>
		createLazyRoute( 'monetize-subscriptions' )( {
			component: d.default,
		} )
	)
);

export const monetizeSubscriptionRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getMonetizeSubscriptionsPageTitle(),
			},
		],
	} ),
	getParentRoute: () => monetizeSubscriptionsRoute,
	path: '$subscriptionId',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/monetize-subscriptions/subscription' ).then( ( d ) =>
		createLazyRoute( 'monetize-subscription' )( {
			component: d.default,
		} )
	)
);

export const taxDetailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Tax details' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: '/tax-details',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( geoLocationQuery() ),
			queryClient.ensureQueryData( countryListQuery() ),
			queryClient.ensureQueryData( userTaxDetailsQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/billing/tax-details' ).then( ( d ) =>
		createLazyRoute( 'tax-details' )( {
			component: d.default,
		} )
	)
);

export const securityRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Security' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'security',
} );

export const securityIndexRoute = createRoute( {
	getParentRoute: () => securityRoute,
	path: '/',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( accountRecoveryQuery() ),
			queryClient.ensureQueryData( connectedApplicationsQuery() ),
			queryClient.ensureQueryData( sshKeysQuery() ),
			...( isEnabled( 'me/legacy-contact' )
				? [ queryClient.ensureQueryData( legacyContactsQuery() ) ]
				: [] ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security' ).then( ( d ) =>
		createLazyRoute( 'security' )( {
			component: d.default,
		} )
	)
);

export const securityPasswordRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Password' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/password',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/password' ).then( ( d ) =>
		createLazyRoute( 'security-password' )( {
			component: d.default,
		} )
	)
);

export const securityAccountRecoveryRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account recovery' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/account-recovery',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( accountRecoveryQuery() ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/account-recovery' ).then( ( d ) =>
		createLazyRoute( 'security-account-recovery' )( {
			component: d.default,
		} )
	)
);

export const securityTwoStepAuthRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Two-step authentication' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/two-step-auth',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( smsCountryCodesQuery() ),
		] );
	},
} );

export const securityTwoStepAuthIndexRoute = createRoute( {
	getParentRoute: () => securityTwoStepAuthRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/two-step-auth' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth' )( {
			component: d.default,
		} )
	)
);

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
	import( '../../app-dotcom/routes/me/security/two-step-auth/app' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-app' )( {
			component: d.default,
		} )
	)
);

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
	import( '../../app-dotcom/routes/me/security/two-step-auth/sms' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-sms' )( {
			component: d.default,
		} )
	)
);

export const securityTwoStepAuthBackupCodesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Backup codes' ),
			},
		],
	} ),
	getParentRoute: () => securityTwoStepAuthRoute,
	path: '/backup-codes',
	loader: () => queryClient.ensureQueryData( userSettingsQuery() ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/two-step-auth/backup-codes' ).then( ( d ) =>
		createLazyRoute( 'security-two-step-auth-backup-codes' )( {
			component: d.default,
		} )
	)
);

export const securitySshKeyRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'SSH keys' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	loader: () => queryClient.ensureQueryData( sshKeysQuery() ),
	path: '/ssh-key',
	validateSearch: ( search ): { back_to?: 'site-settings-sftp-ssh' } => {
		return {
			back_to: search.back_to === 'site-settings-sftp-ssh' ? 'site-settings-sftp-ssh' : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/ssh-key' ).then( ( d ) =>
		createLazyRoute( 'security-ssh-key' )( {
			component: d.default,
		} )
	)
);

export const securityConnectedAppsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connected applications' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/connected-apps',
	loader: () => queryClient.ensureQueryData( connectedApplicationsQuery() ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/connected-apps' ).then( ( d ) =>
		createLazyRoute( 'security-connected-apps' )( {
			component: d.default,
		} )
	)
);

export const securitySocialLoginsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Social logins' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/social-logins',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/social-logins' ).then( ( d ) =>
		createLazyRoute( 'security-social-logins' )( {
			component: d.default,
		} )
	)
);

export const securityLegacyContactRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Legacy contact' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/legacy-contact',
	loader: () => queryClient.ensureQueryData( legacyContactsQuery() ),
} );

export const securityLegacyContactIndexRoute = createRoute( {
	getParentRoute: () => securityLegacyContactRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/legacy-contact' ).then( ( d ) =>
		createLazyRoute( 'security-legacy-contact' )( {
			component: d.default,
		} )
	)
);

export const securityLegacyContactPrintRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Legacy contact' ),
			},
		],
	} ),
	getParentRoute: () => securityLegacyContactRoute,
	path: '/print',
	loader: async () => {
		const [ contact ] = await queryClient.ensureQueryData( legacyContactsQuery() );
		if ( contact ) {
			// The access key shown on this page is only returned by the
			// single-contact endpoint, so prefetch it here.
			await queryClient.ensureQueryData( legacyContactQuery( contact.legacy_contact_id ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/security/legacy-contact/print' ).then( ( d ) =>
		createLazyRoute( 'security-legacy-contact-print' )( {
			component: d.default,
		} )
	)
);

export const privacyRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Privacy' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'privacy',
	loader: () =>
		isEnabled( 'me/email-tracking-consent' )
			? queryClient.ensureQueryData( userNotificationsSettingsQuery() )
			: undefined,
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/privacy' ).then( ( d ) =>
		createLazyRoute( 'privacy' )( {
			component: d.default,
		} )
	)
);

export const notificationsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Notifications' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'notifications',
} );

export const notificationsIndexRoute = createRoute( {
	getParentRoute: () => notificationsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/notifications' ).then( ( d ) =>
		createLazyRoute( 'notifications' )( {
			component: d.default,
		} )
	)
);

export const notificationsSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Sites' ),
			},
		],
	} ),
	getParentRoute: () => notificationsRoute,
	path: '/sites',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/notifications/sites' ).then( ( d ) =>
		createLazyRoute( 'notifications-sites' )( {
			component: d.default,
		} )
	)
);

export const notificationsEmailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Emails' ),
			},
		],
	} ),
	getParentRoute: () => notificationsRoute,
	path: '/emails',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/notifications/emails' ).then( ( d ) =>
		createLazyRoute( 'notifications-emails' )( {
			component: d.default,
		} )
	)
);

export const notificationsCommentsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Comments' ),
			},
		],
	} ),
	getParentRoute: () => notificationsRoute,
	path: '/comments',
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( userNotificationsSettingsQuery() ),
			queryClient.ensureQueryData( userNotificationsDevicesQuery() ),
		] ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/notifications/comments' ).then( ( d ) =>
		createLazyRoute( 'notifications-comments' )( {
			component: d.default,
		} )
	)
);

export const notificationsExtrasRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Extras' ),
			},
		],
	} ),
	getParentRoute: () => notificationsRoute,
	path: '/extras',
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( userNotificationsSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/notifications/extras' ).then( ( d ) =>
		createLazyRoute( 'notifications-extras' )( {
			component: d.default,
		} )
	)
);

export const blockedSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Blocked sites' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'blocked-sites',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/blocked-sites' ).then( ( d ) =>
		createLazyRoute( 'blocked-sites' )( {
			component: d.default,
		} )
	)
);

export const preferencesReaderRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Reader' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'reader',
	loader: async () => {
		await queryClient.ensureQueryData( rawUserPreferencesQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/reader' ).then( ( d ) =>
		createLazyRoute( 'preferences-reader' )( {
			component: d.default,
		} )
	)
);

export const wordpressLabsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Labs' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'wordpress-labs',
	beforeLoad: async () => {
		if ( ! isEnabled( 'wordpress-labs' ) ) {
			throw dashboardRedirect( { to: '/me/preferences', replace: true } );
		}
	},
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			queryClient.prefetchQuery( sitesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/wordpress-labs' ).then( ( d ) =>
		createLazyRoute( 'wordpress-labs' )( {
			component: d.default,
		} )
	)
);

export const appearanceRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Appearance' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'appearance',
	beforeLoad: async ( { context } ) => {
		if (
			! context.config.supports.darkMode ||
			! context.config.supports.colorScheme ||
			isDashboardBackport()
		) {
			throw dashboardRedirect( { to: '/me/preferences', replace: true } );
		}

		// Gate the page like the Appearance summary button so it can't be reached by direct URL.
		const preferences = await queryClient.ensureQueryData( rawUserPreferencesQuery() );
		const hasUsedColorScheme = preferences[ 'hosting-dashboard-color-scheme' ] !== undefined;

		if ( ! isEnabled( 'dashboard/dark-mode-rollout' ) && ! hasUsedColorScheme ) {
			throw dashboardRedirect( { to: '/me/preferences', replace: true } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/appearance' ).then( ( d ) =>
		createLazyRoute( 'appearance' )( {
			component: d.default,
		} )
	)
);

export const languageRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Language' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'language',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/language' ).then( ( d ) =>
		createLazyRoute( 'language' )( {
			component: d.default,
		} )
	)
);

export const wordpressDefaultsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Account defaults' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'defaults',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/defaults' ).then( ( d ) =>
		createLazyRoute( 'preferences-defaults' )( {
			component: d.default,
		} )
	)
);

export const appsRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'apps',
	beforeLoad: () => {
		throw dashboardRedirect( {
			href: localizeUrl( 'https://apps.wordpress.com/' ),
			reloadDocument: true,
		} );
	},
} );

export const getAppsRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'get-apps',
	beforeLoad: () => {
		throw dashboardRedirect( {
			href: localizeUrl( 'https://apps.wordpress.com/' ),
			reloadDocument: true,
		} );
	},
} );

export const mcpLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'mcp',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/preferences/mcp' } );
	},
} );

export const mcpLegacySubpageRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'mcp/$',
	beforeLoad: ( { params } ) => {
		switch ( params._splat ) {
			case 'read':
				throw dashboardRedirect( { to: '/me/preferences/mcp/read' } );
			case 'write':
				throw dashboardRedirect( { to: '/me/preferences/mcp/write' } );
			case 'mcp-sites':
			case 'add-site':
				throw dashboardRedirect( { to: '/me/preferences/mcp/mcp-sites' } );
			case 'setup':
				throw dashboardRedirect( { to: '/me/preferences/mcp/setup' } );
			default:
				throw dashboardRedirect( { to: '/me/preferences/mcp' } );
		}
	},
} );

export const privacyLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'privacy',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/preferences/privacy' } );
	},
} );

export const blockedSitesLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'blocked-sites',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/preferences/blocked-sites' } );
	},
} );

export const profileLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'profile',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/account' } );
	},
} );

export const agentRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Agent' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'agent',
	loader: async () => queryClient.ensureQueryData( isAutomatticianQuery() ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/agent' ).then( ( d ) =>
		createLazyRoute( 'agent' )( {
			component: d.default,
		} )
	)
);

export const mcpRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'AI and MCP' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'mcp',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			// The MCP Tracks audience props read Automattician status on first render (view events).
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const mcpIndexRoute = createRoute( {
	getParentRoute: () => mcpRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/mcp' ).then( ( d ) =>
		createLazyRoute( 'mcp' )( {
			component: d.default,
		} )
	)
);

export const mcpSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'MCP Client Setup' ),
			},
		],
	} ),
	getParentRoute: () => mcpRoute,
	path: 'setup',
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/mcp/setup' ).then( ( d ) =>
		createLazyRoute( 'mcp-setup' )( {
			component: d.default,
		} )
	)
);

export const mcpMcpSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage MCP access by site' ),
			},
		],
	} ),
	getParentRoute: () => mcpRoute,
	path: 'mcp-sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/mcp/mcp-sites' ).then( ( d ) =>
		createLazyRoute( 'mcp-mcp-sites' )( {
			component: d.default,
		} )
	)
);

export const mcpReadRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Read' ),
			},
		],
	} ),
	getParentRoute: () => mcpRoute,
	path: 'read',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/mcp/read' ).then( ( d ) =>
		createLazyRoute( 'mcp-read' )( {
			component: d.default,
		} )
	)
);

export const mcpWriteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Write' ),
			},
		],
	} ),
	getParentRoute: () => mcpRoute,
	path: 'write',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/me/preferences/mcp/write' ).then( ( d ) =>
		createLazyRoute( 'mcp-write' )( {
			component: d.default,
		} )
	)
);

export const createMeRoutes = ( config: AppConfig ) => {
	if ( ! config.supports.me ) {
		return [];
	}

	const preferencesChildren: AnyRoute[] = [
		preferencesIndexRoute,
		privacyRoute,
		languageRoute,
		wordpressDefaultsRoute,
	];
	if ( config.supports.reader ) {
		preferencesChildren.push( blockedSitesRoute );
		preferencesChildren.push( preferencesReaderRoute );
	}
	if ( isEnabled( 'wordpress-labs' ) ) {
		preferencesChildren.push( wordpressLabsRoute );
	}
	if ( config.supports.darkMode && config.supports.colorScheme ) {
		preferencesChildren.push( appearanceRoute );
	}
	if ( isEnabled( 'mcp-settings' ) ) {
		preferencesChildren.push(
			mcpRoute.addChildren( [
				mcpIndexRoute,
				mcpSetupRoute,
				mcpMcpSitesRoute,
				mcpReadRoute,
				mcpWriteRoute,
			] )
		);
	}
	const meRoutes: AnyRoute[] = [
		meIndexRoute,
		accountRoute,
		preferencesChildren.length > 0
			? preferencesRoute.addChildren( preferencesChildren )
			: preferencesRoute,
		mcpLegacyRedirectRoute,
		mcpLegacySubpageRedirectRoute,
		privacyLegacyRedirectRoute,
		blockedSitesLegacyRedirectRoute,
		profileLegacyRedirectRoute,
	];

	meRoutes.push(
		billingRoute.addChildren( [
			billingIndexRoute,
			billingHistoryRoute.addChildren( [ billingHistoryIndexRoute, receiptRoute ] ),
			...( config.supports.me.billing && config.supports.me.billing.monetizeSubscriptions
				? [
						monetizeSubscriptionsRoute.addChildren( [
							monetizeSubscriptionsIndexRoute,
							monetizeSubscriptionRoute,
						] ),
					]
				: [] ),
			purchasesRoute.addChildren( [
				purchasesIndexRoute,
				purchaseSettingsRoute.addChildren( [
					purchaseSettingsIndexRoute,
					changePaymentMethodRoute,
					cancelPurchaseRoute,
					siteActionsRoute,
					...( isEnabled( 'purchases/site-transfer' ) ? [ movePurchaseRoute ] : [] ),
				] ),
			] ),
			paymentMethodsRoute.addChildren( [ paymentMethodsIndexRoute, addPaymentMethodRoute ] ),
			taxDetailsRoute,
		] )
	);

	meRoutes.push(
		securityRoute.addChildren( [
			securityIndexRoute,
			securityPasswordRoute,
			securityAccountRecoveryRoute,
			securityTwoStepAuthRoute.addChildren( [
				securityTwoStepAuthIndexRoute,
				securityTwoStepAuthAppRoute,
				securityTwoStepAuthSMSRoute,
				securityTwoStepAuthBackupCodesRoute,
			] ),
			...( config.supports.me.security && config.supports.me.security.sshKey
				? [ securitySshKeyRoute ]
				: [] ),
			securityConnectedAppsRoute,
			securitySocialLoginsRoute,
			...( isEnabled( 'me/legacy-contact' )
				? [
						securityLegacyContactRoute.addChildren( [
							securityLegacyContactIndexRoute,
							securityLegacyContactPrintRoute,
						] ),
					]
				: [] ),
		] )
	);

	meRoutes.push(
		notificationsRoute.addChildren( [
			notificationsIndexRoute,
			notificationsSitesRoute,
			notificationsEmailsRoute,
			notificationsCommentsRoute,
			notificationsExtrasRoute,
		] )
	);

	if ( config.supports.me.apps ) {
		meRoutes.push( appsRedirectRoute, getAppsRedirectRoute );
	}

	if ( isEnabled( 'mcp-settings' ) ) {
		meRoutes.push( agentRoute );
	}

	return [ meRoute.addChildren( meRoutes ) ];
};
