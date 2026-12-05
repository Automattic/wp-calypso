import { purchaseQuery, receiptQuery } from '@automattic/api-queries';
import page from '@automattic/calypso-router';
import { getUrlParts } from '@automattic/calypso-url';
import { ExternalLink } from '@automattic/components';
import { CheckoutErrorBoundary } from '@automattic/composite-checkout';
import { SUPPORT_STATUS_QUERY_KEY } from '@automattic/help-center/src/data/use-support-status';
import { localizeUrl, useHasEnTranslation } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useShoppingCart } from '@automattic/shopping-cart';
import { invokeSurvicateEvent } from '@automattic/survicate';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addQueryArgs, removeQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import React, { useState, useEffect, useRef } from 'react';
import Loading from 'calypso/components/loading';
import Main from 'calypso/components/main';
import {
	CHECKOUT_SUCCESS_FLASH_ID,
	CHECKOUT_SUCCESS_PLAN_PARAM,
} from 'calypso/dashboard/app/checkout-success-flash';
import {
	RENEWAL_SUCCESS_FLASH_ID,
	RENEWAL_SUCCESS_PURCHASE_PARAM,
} from 'calypso/dashboard/app/checkout-success-flash/renewal-success-flash-message';
import { dashboardLink, dashboardOrigins } from 'calypso/dashboard/utils/link';
import { useInitialIsInStepContainerV2FlowContext } from 'calypso/layout/utils';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import CalypsoShoppingCartProvider from 'calypso/my-sites/checkout/calypso-shopping-cart-provider';
import { getRedirectFromPendingPage } from 'calypso/my-sites/checkout/src/lib/pending-page';
import { sendMessageToOpener } from 'calypso/my-sites/checkout/src/lib/popup';
import useCartKey from 'calypso/my-sites/checkout/use-cart-key';
import { useDispatch } from 'calypso/state';
import { fetchCurrentUser } from 'calypso/state/current-user/actions';
import { errorNotice, successNotice } from 'calypso/state/notices/actions';
import { getCalypsoQueryClient } from 'calypso/state/query-client';
import { requestSite } from 'calypso/state/sites/actions';
import usePurchaseOrder from '../../src/hooks/use-purchase-order';
import { logStashLoadErrorEvent } from '../../src/lib/analytics';
import { recordCompletedPurchaseAnalytics } from '../../src/lib/record-completed-purchase-analytics';
import { SUCCESS } from '../../src/types/order-transaction';
import {
	PLAN_AND_DOMAIN_NOTICE_QUERY_VALUE,
	PURCHASE_NOTICE_QUERY_KEY,
} from '../purchase-notice-constants';
import type { OrderTransaction, OrderTransactionSuccess } from '../../src/types/order-transaction';
import type { RedirectInstructions } from 'calypso/my-sites/checkout/src/lib/pending-page';
import type { CalypsoDispatch } from 'calypso/state/types';

import './style.scss';

interface CheckoutPendingProps {
	orderId: number | ':orderId';
	receiptId: number | undefined;
	siteSlug?: string;
	redirectTo?: string;
	/**
	 * `fromSiteSlug` is the Jetpack site slug passed from the site via url query arg (into
	 * checkout), for use cases when the site slug cannot be retrieved from state, ie- when there
	 * is not a site in context, such as in siteless checkout. As opposed to `siteSlug` which is
	 * the site slug present when the site is in context (ie- when site is connected and user is
	 * logged in).
	 */
	fromSiteSlug?: string;
}

/* eslint-disable wpcalypso/jsx-classname-namespace */

/**
 * A page that polls the orders endpoint for a processing transaction and
 * redirects when done.
 *
 * There are two possible URLs that will render this page:
 *
 * - `/checkout/thank-you/:site/pending/:orderId`
 * - `/checkout/thank-you/no-site/pending/:orderId`
 *
 * The `orderId` prop comes from the last part of the URL and the `siteSlug`
 * prop comes from the `:site` part of the URL and will be empty if there is no
 * site. In some cases (eg: free purchases which do not generate an order),
 * this could be the placeholder `:orderId`. If that happens and there is a
 * `receiptId` prop, the success redirect will still occur, but if it happens
 * when there is no `receiptId`, we cannot know what to do and the user will be
 * redirected to a generic thank-you page.
 *
 * The `redirectTo` prop comes from the `redirect_to` query string parameter.
 * It may include a literal `/pending` as part of the URL; if that's the
 * case, that string will be replaced by the receipt ID when the transaction
 * completes.
 *
 * The `receiptId` prop comes from the query string parameter of the same name.
 * It must be numeric. If set, we know that the transaction is complete and
 * will skip polling for the order.
 */
function CheckoutPending( {
	orderId: orderIdOrPlaceholder,
	receiptId,
	siteSlug,
	redirectTo,
	fromSiteSlug,
}: CheckoutPendingProps ) {
	const orderId = isValidOrderId( orderIdOrPlaceholder ) ? orderIdOrPlaceholder : undefined;

	const { headingText } = useRedirectOnTransactionSuccess( {
		orderId,
		receiptId,
		siteSlug,
		redirectTo,
		fromSiteSlug,
	} );

	const isInStepContainerV2 = useInitialIsInStepContainerV2FlowContext();

	const content = isInStepContainerV2 ? (
		<Step.Loading title={ headingText } delay={ 2000 } />
	) : (
		<Main className="checkout-thank-you__pending">
			<Loading className="checkout__pending-content" title={ headingText } />
		</Main>
	);

	return (
		<>
			<PageViewTracker
				path={
					siteSlug
						? '/checkout/thank-you/:site/pending/:order_id'
						: '/checkout/thank-you/no-site/pending/:order_id'
				}
				title="Checkout Pending"
				properties={ { order_id: orderId, ...( siteSlug && { site: siteSlug } ) } }
			/>
			{ content }
		</>
	);
}

function isValidOrderId( orderId: number | ':orderId' ): orderId is number {
	return Number.isInteger( orderId );
}

// Whether the redirect destination is a page in the multi-site Dashboard (a
// separate SPA reached via a full page load). The Dashboard doesn't read the
// classic `notice` query param and Redux's `displayOnNextPage` notice can't
// survive a cross-app navigation, so these redirects need the Dashboard's own
// `flash` mechanism to show a post-checkout toast. Only absolute URLs are
// considered so relative classic-Calypso destinations never match.
function isDashboardUrl( url: string ): boolean {
	if ( ! /^https?:\/\//.test( url ) ) {
		return false;
	}
	try {
		return dashboardOrigins().includes( new URL( url ).origin );
	} catch {
		return false;
	}
}

/**
 * The classic purchase page only bounces to its Dashboard counterpart (see
 * `client/me/purchases/index.js`) with a full page load, which would cut short
 * any notice shown on it. Renewals without a `redirect_to` land there, so send
 * them straight to the Dashboard page, where the renewal notice can show.
 */
function redirectClassicPurchasePageToDashboard( url: string ): string {
	const match = url.match( /^\/me\/purchases\/[^/?#]+\/(\d+)(?=[?#]|$)/ );
	if ( ! match ) {
		return url;
	}
	return dashboardLink( `/me/billing/purchases/${ match[ 1 ] }` );
}

/**
 * Tags a successful redirect so the destination can show a success toast on
 * arrival. The Dashboard (a separate SPA) can't rely on the classic notice
 * mechanisms, so it gets its own `flash` param: `<RenewalSuccessFlashMessage>`
 * for a renewal, which names the renewed purchase so the Dashboard can look up
 * its new expiry date, and `<CheckoutSuccessFlashMessage>` otherwise. Classic
 * My Home reads `notice`. Both name a newly bought plan.
 */
function addSuccessNoticeParams(
	url: string,
	{
		purchasedPlanSlug,
		isRenewal,
		renewedPurchaseId,
	}: { purchasedPlanSlug?: string; isRenewal: boolean; renewedPurchaseId?: number }
): string {
	const planArgs = purchasedPlanSlug ? { [ CHECKOUT_SUCCESS_PLAN_PARAM ]: purchasedPlanSlug } : {};

	if ( isDashboardUrl( url ) ) {
		// Drop params left over from an earlier checkout started on the same page.
		const cleanUrl = removeQueryArgs(
			url,
			CHECKOUT_SUCCESS_PLAN_PARAM,
			RENEWAL_SUCCESS_PURCHASE_PARAM
		);
		if ( isRenewal && renewedPurchaseId ) {
			return addQueryArgs( cleanUrl, {
				flash: RENEWAL_SUCCESS_FLASH_ID,
				[ RENEWAL_SUCCESS_PURCHASE_PARAM ]: renewedPurchaseId,
			} );
		}
		return addQueryArgs( cleanUrl, { flash: CHECKOUT_SUCCESS_FLASH_ID, ...planArgs } );
	}

	if ( url.startsWith( '/home/' ) ) {
		// Renewals get their own notice (see `triggerPostRedirectNotices`), so drop
		// the generic one a saved signup destination carries.
		return isRenewal
			? removeQueryArgs( url, PURCHASE_NOTICE_QUERY_KEY )
			: addQueryArgs( url, planArgs );
	}

	return url;
}

function performRedirect( url: string ): void {
	if ( url.startsWith( '/' ) ) {
		page( url );
		return;
	}
	window.location.href = url;
}

// If the current page is in the pop-up, notify to the opener and delay the redirection.
// Otherwise, do the redirection immediately.
function notifyAndPerformRedirect(
	siteSlug: string | undefined,
	{ isError, isUnknown, url }: RedirectInstructions
): void {
	if (
		siteSlug &&
		sendMessageToOpener( siteSlug, isError || isUnknown ? 'checkoutFailed' : 'checkoutCompleted' )
	) {
		window.setTimeout( () => performRedirect( url ), 3000 );
		return;
	}

	performRedirect( url );
}

function useRedirectOnTransactionSuccess( {
	orderId,
	receiptId,
	siteSlug,
	redirectTo,
	fromSiteSlug,
}: {
	orderId: number | undefined;
	receiptId: number | undefined;
	siteSlug?: string;
	redirectTo?: string;
	/**
	 * `fromSiteSlug` is the Jetpack site slug passed from the site via url query arg (into
	 * checkout), for use cases when the site slug cannot be retrieved from state, ie- when there
	 * is not a site in context, such as in siteless checkout. As opposed to `siteSlug` which is
	 * the site slug present when the site is in context (ie- when site is connected and user is
	 * logged in).
	 */
	fromSiteSlug?: string;
} ): { headingText: React.ReactNode } {
	const translate = useTranslate();
	const hasEnTranslation = useHasEnTranslation();

	const { isLoading: isLoadingOrder, order: transaction } = usePurchaseOrder( orderId, 5000 );

	const transactionReceiptId = isTransactionSuccessful( transaction )
		? transaction.receiptId
		: undefined;
	const finalReceiptId = receiptId ?? transactionReceiptId;
	const {
		data: receipt,
		isSuccess: isReceiptSuccess,
		isError: isReceiptError,
	} = useQuery( {
		...receiptQuery( finalReceiptId ?? 0, { includeFailedPurchases: true } ),
		enabled: !! finalReceiptId,
	} );
	const isReceiptLoaded = isReceiptSuccess || isReceiptError;

	const reduxDispatch = useDispatch();
	const queryClient = useQueryClient();
	const cartKey = useCartKey();
	const { reloadFromServer: reloadCart } = useShoppingCart( cartKey );

	const firstItem = receipt?.items[ 0 ];
	const isRenewal = receipt?.items.some( ( item ) => item.type === 'recurring' ) ?? false;
	const productName = firstItem?.variation || firstItem?.product || '';

	// The `domain-and-plan` flow sets `redirect_to=/home/<site>`, so a successful
	// plan + domain purchase lands the user on `/home/<site>` instead of the
	// thank-you page. Detect that purchase shape from the receipt items so the
	// destination can dispatch a success toast on arrival.
	const isPlanAndDomainPurchase =
		( receipt?.items.some( ( item ) => item.is_plan ) &&
			receipt?.items.some( ( item ) => item.is_domain_registration ) ) ??
		false;
	const purchasedPlanSlug = receipt?.items.find(
		( item ) => item.is_plan && item.type === 'new purchase'
	)?.wpcom_product_slug;
	const blogId = firstItem?.site_id;
	const saasRedirectUrl = receipt?.items.reduce< string | undefined >(
		( url, item ) => url ?? ( item.saas_redirect_url || undefined ),
		undefined
	);
	const resolvedPurchaseId =
		receipt?.items.find( ( item ) => item.store_subscription_id )?.store_subscription_id ??
		undefined;

	// Checkout lets the customer choose whether a manual renewal turns auto-renew
	// back on, so the renewal notice has to read the result.
	const renewedPurchaseId = isRenewal ? resolvedPurchaseId : undefined;
	const { data: renewedPurchaseWillAutoRenew, isFetchedAfterMount: isRenewedPurchaseFetched } =
		useQuery( {
			...purchaseQuery( renewedPurchaseId ?? 0 ),
			enabled: !! renewedPurchaseId,
			// Checkout may have cached this purchase from before the renewal.
			staleTime: 0,
			retry: false,
			select: ( purchase ) => purchase.is_auto_renew_enabled,
		} );

	const { searchParams } = getUrlParts( redirectTo || '/' );
	const isConnectAfterCheckoutFlow =
		searchParams.size &&
		searchParams.get( 'from' ) === 'connect-after-checkout' &&
		searchParams.get( 'connect_url_redirect' ) === 'true';
	// Prefer checkout_type from the receipt (more reliable) and fall back to
	// the query string for receipts fetched before the field was available.
	const isUnifiedCheckout =
		( receipt?.checkout_type ?? searchParams.get( 'checkout_type' ) ) === 'unified';

	// For unified checkout (logged-out flow where a new account + site are
	// created before the transaction), we re-fetch the current user once the
	// receipt is available. By the time the pending page has finished polling
	// for the transaction, enough time has passed for the server to propagate
	// the new site, so a fresh fetch reliably returns site_count >= 1. Without
	// this, siteSelection receives a stale site_count = 0 and renders "You
	// don't have any sites yet" instead of the thank-you page.
	const didRefreshUserForUnified = useRef( false );
	const [ isUserRefreshedForUnified, setIsUserRefreshedForUnified ] = useState( false );
	useEffect( () => {
		if ( ! isUnifiedCheckout || ! blogId || didRefreshUserForUnified.current ) {
			return;
		}
		didRefreshUserForUnified.current = true;
		( reduxDispatch( fetchCurrentUser() ) as Promise< unknown > )
			.catch( () => {} )
			.finally( () => setIsUserRefreshedForUnified( true ) );
	}, [ isUnifiedCheckout, blogId, reduxDispatch ] );

	const defaultPendingText = translate( 'Almost there—we’re currently finalizing your order.' );
	const connectingJetpackText = translate(
		"Transaction finalized – we're now connecting Jetpack."
	);

	const [ headingText, setHeadingText ] = useState( defaultPendingText );

	// Redirect and display notices.
	const didRedirect = useRef( false );
	useEffect( () => {
		if ( didRedirect.current ) {
			return;
		}

		// Make sure the cart is always fresh if anything changes. This way, once
		// the order completes and the server empties the cart, the front-end will
		// get an updated cached cart and future pages will show the cart correctly
		// as empty.
		reloadCart().catch( () => {
			// No need to do anything here. CartMessages will report this error to the user.
		} );

		// Wait for the receipt to load before redirecting so we can display the
		// correct notification and possibly run analytics.
		if ( finalReceiptId && ! isReceiptLoaded ) {
			return;
		}
		if ( renewedPurchaseId && ! isRenewedPurchaseFetched ) {
			return;
		}

		// For siteless purchases where the new site's ID was unknown at the time the
		// redirect URL was generated (e.g. redirect payment methods like PayPal that
		// build the thank-you URL before the transaction begins), resolve the site using
		// the blogId from the receipt. Two cases are handled:
		//
		// 1. redirectTo is '/' or empty: construct the full thank-you URL from blogId
		//    and receiptId, preserving any query params (e.g. ?checkout_type=unified).
		// 2. redirectTo contains a ':siteId' placeholder: replace it with the real blogId.
		//    This covers the onboarding cookie URL and ecommerce plan thank-you URL paths.
		const { pathname, search } = redirectTo
			? getUrlParts( redirectTo )
			: { pathname: undefined, search: '' };
		const effectiveRedirectTo = ( () => {
			if ( ( ! redirectTo || pathname === '/' ) && blogId && finalReceiptId ) {
				return `/checkout/thank-you/${ blogId }/${ finalReceiptId }${ search }`;
			}
			if ( blogId && redirectTo?.includes( ':siteId' ) ) {
				return redirectTo.replaceAll( ':siteId', String( blogId ) );
			}
			return redirectTo;
		} )();

		const pendingRedirect = getRedirectFromPendingPage( {
			isLoadingOrder,
			transaction,
			orderId,
			receiptId,
			redirectTo: effectiveRedirectTo,
			siteSlug,
			saasRedirectUrl,
			fromSiteSlug,
			purchaseId: resolvedPurchaseId,
			receipt,
		} );

		if ( ! pendingRedirect ) {
			return;
		}
		const redirectInstructions = {
			...pendingRedirect,
			url: redirectClassicPurchasePageToDashboard( pendingRedirect.url ),
		};

		// For unified checkout, wait for the current user to be re-fetched
		// (triggered by the useEffect above) before proceeding. This ensures
		// site_count is up-to-date in Redux so siteSelection doesn't incorrectly
		// bail with "You don't have any sites yet" on the thank-you page.
		if ( isUnifiedCheckout && blogId && ! isUserRefreshedForUnified ) {
			return;
		}

		didRedirect.current = true;
		if ( ! redirectInstructions.isError && ! redirectInstructions.isUnknown ) {
			invokeSurvicateEvent( 'purchaseCompleted' );
		}
		if ( isConnectAfterCheckoutFlow ) {
			setHeadingText( connectingJetpackText );
		}
		triggerPostRedirectNotices( {
			redirectInstructions,
			isRenewal,
			productName,
			willAutoRenew: renewedPurchaseWillAutoRenew === true,
			hasEnTranslation,
			translate,
			reduxDispatch,
		} );

		// Pre-populate the Redux sites store with the newly-purchased site so
		// that the thank-you page can use it immediately on arrival.
		if ( blogId ) {
			reduxDispatch( requestSite( blogId ) );
		}

		// Help Center reads Calypso's client; this page renders under the api-queries one.
		queryClient.invalidateQueries( { queryKey: SUPPORT_STATUS_QUERY_KEY } );
		getCalypsoQueryClient()?.invalidateQueries( { queryKey: SUPPORT_STATUS_QUERY_KEY } );

		// For plan + domain purchases the `domain-and-plan` flow sends the user to
		// `/home/<site>` instead of the thank-you page. Tag the destination URL with
		// a `notice` query param so the destination can dispatch a success toast on
		// arrival - we cannot dispatch from here because the global notice renderer
		// has no concept of "show only on the next page".
		let finalUrl = isPlanAndDomainPurchase
			? addQueryArgs( redirectInstructions.url, {
					[ PURCHASE_NOTICE_QUERY_KEY ]: PLAN_AND_DOMAIN_NOTICE_QUERY_VALUE,
				} )
			: redirectInstructions.url;

		if ( ! redirectInstructions.isError && ! redirectInstructions.isUnknown ) {
			finalUrl = addSuccessNoticeParams( finalUrl, {
				purchasedPlanSlug,
				isRenewal,
				renewedPurchaseId: resolvedPurchaseId,
			} );
		}

		const finalRedirectInstructions = { ...redirectInstructions, url: finalUrl };

		// This is the first point where we know the purchase is complete, so
		// record it before leaving the page.
		if ( receipt && ! redirectInstructions.isError && ! redirectInstructions.isUnknown ) {
			recordCompletedPurchaseAnalytics( receipt ).then( () =>
				notifyAndPerformRedirect( siteSlug, finalRedirectInstructions )
			);
			return;
		}

		notifyAndPerformRedirect( siteSlug, finalRedirectInstructions );
	}, [
		isLoadingOrder,
		saasRedirectUrl,
		isConnectAfterCheckoutFlow,
		isUnifiedCheckout,
		isUserRefreshedForUnified,
		connectingJetpackText,
		finalReceiptId,
		isReceiptLoaded,
		isRenewal,
		isPlanAndDomainPurchase,
		purchasedPlanSlug,
		blogId,
		orderId,
		productName,
		receipt,
		receiptId,
		redirectTo,
		queryClient,
		reduxDispatch,
		reloadCart,
		siteSlug,
		transaction,
		translate,
		fromSiteSlug,
		resolvedPurchaseId,
		renewedPurchaseId,
		isRenewedPurchaseFetched,
		renewedPurchaseWillAutoRenew,
		hasEnTranslation,
	] );

	return { headingText };
}

function isTransactionSuccessful(
	transaction: OrderTransaction | null | undefined
): transaction is OrderTransactionSuccess {
	return transaction?.processingStatus === SUCCESS;
}

function triggerPostRedirectNotices( {
	redirectInstructions,
	isRenewal,
	productName,
	willAutoRenew,
	hasEnTranslation,
	translate,
	reduxDispatch,
}: {
	redirectInstructions: RedirectInstructions;
	isRenewal: boolean;
	productName: string;
	willAutoRenew: boolean;
	hasEnTranslation: ReturnType< typeof useHasEnTranslation >;
	translate: ReturnType< typeof useTranslate >;
	reduxDispatch: CalypsoDispatch;
} ): void {
	if ( redirectInstructions.isError ) {
		const defaultFailErrorNotice = translate(
			"Sorry, we couldn't process your payment. Please try again later."
		);
		reduxDispatch(
			errorNotice( defaultFailErrorNotice, {
				isPersistent: true,
			} )
		);
		return;
	}

	if ( redirectInstructions.isUnknown ) {
		const unknownNotice = translate( 'Oops! Something went wrong. Please try again later.' );
		reduxDispatch(
			errorNotice( unknownNotice, {
				isPersistent: true,
			} )
		);
		return;
	}

	// The Dashboard never renders Calypso notices; it shows its own renewal
	// notice from the params `addSuccessNoticeParams` adds to the URL.
	if ( isRenewal && ! isDashboardUrl( redirectInstructions.url ) ) {
		displayRenewalSuccessNotice( {
			productName,
			willAutoRenew,
			hasEnTranslation,
			translate,
			reduxDispatch,
		} );
		return;
	}
}

function displayRenewalSuccessNotice( {
	productName,
	willAutoRenew,
	hasEnTranslation,
	translate,
	reduxDispatch,
}: {
	productName: string;
	willAutoRenew: boolean;
	hasEnTranslation: ReturnType< typeof useHasEnTranslation >;
	translate: ReturnType< typeof useTranslate >;
	reduxDispatch: CalypsoDispatch;
} ): void {
	const components = {
		a: (
			<ExternalLink
				href={ localizeUrl( 'https://wordpress.com/support/manage-purchases/automatic-renewal/' ) }
				localizeUrl={ false }
				icon
			/>
		),
	};
	// Until the message for a purchase that stays off auto-renew is translated,
	// show the one used before customers could keep auto-renew off.
	const message =
		willAutoRenew ||
		! hasEnTranslation(
			'Success! You renewed %(productName)s. {{a}}Learn more about renewals{{/a}}'
		)
			? translate(
					'Success! You renewed %(productName)s. We will attempt to automatically renew it in the future. {{a}}Learn more about renewals{{/a}}',
					{
						args: { productName },
						components,
						comment:
							'Toast shown after a manual subscription renewal. %(productName)s is the renewed product. {{a}}…{{/a}} wraps the "Learn more about renewals" link text.',
					}
				)
			: translate( 'Success! You renewed %(productName)s. {{a}}Learn more about renewals{{/a}}', {
					args: { productName },
					components,
					comment:
						'Toast shown after a manual subscription renewal that leaves auto-renew off. %(productName)s is the renewed product. {{a}}…{{/a}} wraps the "Learn more about renewals" link text.',
				} );

	reduxDispatch( successNotice( message, { displayOnNextPage: true } ) );
}

const logCheckoutError = ( error: Error ) => {
	logStashLoadErrorEvent( 'checkout_pending', error );
};

export default function CheckoutPendingWrapper( props: CheckoutPendingProps ) {
	const translate = useTranslate();
	return (
		<CheckoutErrorBoundary
			errorMessage={ translate( 'Sorry, there was an error loading this page.' ) }
			onError={ logCheckoutError }
		>
			<CalypsoShoppingCartProvider>
				<CheckoutPending { ...props } />
			</CalypsoShoppingCartProvider>
		</CheckoutErrorBoundary>
	);
}
