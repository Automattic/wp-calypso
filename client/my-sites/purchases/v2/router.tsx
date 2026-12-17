import calypsoConfig from '@automattic/calypso-config';
import { createRootRouteWithContext, createRouter } from '@tanstack/react-router';
import { APP_CONTEXT_DEFAULT_CONFIG } from 'calypso/dashboard/app/context';
import { handleOnCatch, initLogger } from 'calypso/dashboard/app/logger';
import * as appRouterDomains from 'calypso/dashboard/app-dotcom/routes/domains/domain/route';
import { emailsAddMailboxRoute } from 'calypso/dashboard/app-dotcom/routes/emails/add-mailbox/domain/provider/interval/route';
import * as appRouterEmails from 'calypso/dashboard/app-dotcom/routes/emails/route';
import { billingHistoryReceiptRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/history/receipt/route';
import {
	billingHistoryIndexRoute,
	billingHistoryRoute as meBillingHistoryRoute,
} from 'calypso/dashboard/app-dotcom/routes/me/billing/history/route';
import { billingPaymentMethodsAddRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/payment-methods/add/route';
import {
	billingPaymentMethodsIndexRoute,
	billingPaymentMethodsRoute as mePaymentMethodsRoute,
} from 'calypso/dashboard/app-dotcom/routes/me/billing/payment-methods/route';
import { billingPurchaseCancelRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/cancel/route';
import { billingPurchaseMoveRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/move/route';
import { billingPurchasePaymentMethodChangeRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import {
	billingPurchaseIndexRoute,
	billingPurchaseRoute,
} from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/route';
import { billingPurchaseSiteActionsRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/site-actions/action/route';
import {
	billingPurchasesIndexRoute,
	billingPurchasesRoute,
} from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/route';
import { siteRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/route';
import { isJetpackCloud } from 'calypso/dashboard/utils/jetpack';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import Root from 'calypso/sites/v2/components/root';
import {
	createBrowserHistoryAndMemoryRouterSync,
	getRouterOptions,
} from 'calypso/sites/v2/utils/router';
import type { AnyRoute } from '@tanstack/react-router';
import type { AppConfig } from 'calypso/dashboard/app/context';
import type { RootRouterContext } from 'calypso/dashboard/app/router/root';
import type { ErrorInfo } from 'react';

/**
 * Mutates route singletons owned by `calypso/dashboard/app-dotcom/routes/me`. That is
 * safe only because the Dashboard's own `me` route tree is never built in the
 * Calypso bundle (it is built on the `my.wordpress.com` Dashboard environment
 * instead), so nothing else observes these objects. If that ever stops being
 * true, this has to become an options-copy plus a route indirection inside
 * `client/dashboard/billing`.
 */
function rehome< TRoute extends AnyRoute >(
	route: TRoute,
	getParentRoute: () => AnyRoute,
	path: string
): TRoute {
	Object.assign( route.options, { getParentRoute, path } );
	return route;
}

/**
 * Routes the billing components can navigate to that live outside this subtree.
 * They are included so `.fullPath`/`.to` resolve to real URLs; actually visiting
 * one leaves the embedded router, because the history sync hands any path this
 * tree owns no component for back to page.js (or, on Jetpack Cloud, to
 * WordPress.com).
 */
function createExitRoute< TRoute extends AnyRoute >(
	route: TRoute,
	getParentRoute: () => AnyRoute,
	path: string
): TRoute {
	Object.assign( route.options, {
		getParentRoute,
		path,
		beforeLoad: undefined,
		loader: undefined,
		component: () => null,
	} );
	return route;
}

export const rootRoute = createRootRouteWithContext< RootRouterContext >()( {
	component: Root,
} );

const createRouteTree = () => {
	const subscriptionsRoute = rehome(
		billingPurchasesRoute,
		() => rootRoute,
		'purchases/subscriptions/$siteSlug'
	);
	const billingHistoryRoute = rehome(
		meBillingHistoryRoute,
		() => rootRoute,
		'purchases/billing-history/$siteSlug'
	);
	const paymentMethodsRoute = rehome(
		mePaymentMethodsRoute,
		() => rootRoute,
		'purchases/payment-methods/$siteSlug'
	);

	const emailsRoute = createExitRoute( appRouterEmails.emailsRoute, () => rootRoute, 'emails' );

	return rootRoute.addChildren( [
		subscriptionsRoute.addChildren( [
			billingPurchasesIndexRoute,
			billingPurchaseRoute.addChildren( [
				billingPurchaseIndexRoute,
				billingPurchasePaymentMethodChangeRoute,
				billingPurchaseCancelRoute,
				billingPurchaseSiteActionsRoute,
				...( calypsoConfig.isEnabled( 'purchases/site-transfer' )
					? [ billingPurchaseMoveRoute ]
					: [] ),
			] ),
		] ),
		billingHistoryRoute.addChildren( [ billingHistoryIndexRoute, billingHistoryReceiptRoute ] ),
		paymentMethodsRoute.addChildren( [
			billingPaymentMethodsIndexRoute,
			billingPaymentMethodsAddRoute,
		] ),
		createExitRoute( siteRoute, () => rootRoute, 'sites/$siteSlug' ),
		createExitRoute( appRouterDomains.domainRoute, () => rootRoute, 'domains/$domainName' ),
		emailsRoute.addChildren( [
			createExitRoute(
				emailsAddMailboxRoute,
				() => emailsRoute,
				'add-mailbox/$domain/$provider/$interval'
			),
		] ),
	] );
};

/**
 * Jetpack Cloud serves only the `/purchases/*` pages. Every other path the
 * billing components link to (sites, domains, emails, tax details, …) is a
 * Dashboard route, so it is sent to the WordPress.com Dashboard.
 */
export function getJetpackCloudExternalUrl( url: string ): string | undefined {
	if ( ! isJetpackCloud() || url === '/purchases' || url.startsWith( '/purchases/' ) ) {
		return undefined;
	}
	return dashboardLink( url );
}

export const { syncBrowserHistoryToRouter, syncMemoryRouterToBrowserHistory } =
	createBrowserHistoryAndMemoryRouterSync( { getExternalUrl: getJetpackCloudExternalUrl } );

export const getRouter = ( config: AppConfig ) => {
	const router = createRouter( {
		...getRouterOptions( config ),
		routeTree: createRouteTree(),
		defaultOnCatch: ( error: unknown, errorInfo: ErrorInfo ) => {
			handleOnCatch( error, errorInfo, router, {
				severity: calypsoConfig( 'env_id' ) === 'production' ? 'error' : 'debug',
				dashboard_backport: true,
			} );
		},
	} );

	initLogger( router );

	return router;
};

export const routerConfig = {
	...APP_CONTEXT_DEFAULT_CONFIG,
	basePath: '/',
};

export default getRouter( routerConfig );
