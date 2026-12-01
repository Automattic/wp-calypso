import { fetchStripeConfiguration } from '@automattic/api-core';
import page from '@automattic/calypso-router';
import { StripeHookProvider } from '@automattic/calypso-stripe';
import { CheckoutErrorBoundary } from '@automattic/composite-checkout';
import { createRequestCartProduct, useShoppingCart } from '@automattic/shopping-cart';
import debugFactory from 'debug';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import A4ALogo from 'calypso/a8c-for-agencies/components/a4a-logo';
import { A4A_MARKETPLACE_LINK } from 'calypso/a8c-for-agencies/components/sidebar-menu/lib/constants';
import {
	getCalypsoCheckoutUrl,
	getCalypsoPendingPageOrigin,
} from 'calypso/my-sites/checkout/calypso-checkout-return-urls';
import {
	useCalypsoCheckoutSignupFlow,
	useCalypsoIsGravatarDomain,
} from 'calypso/my-sites/checkout/calypso-checkout-signup-flow';
import CalypsoShoppingCartProvider from 'calypso/my-sites/checkout/calypso-shopping-cart-provider';
import CheckoutQueryClientProvider from 'calypso/my-sites/checkout/checkout-query-client-provider';
import CartMessageCleanup from 'calypso/my-sites/checkout/src/components/cart-message-cleanup';
import CheckoutMain from 'calypso/my-sites/checkout/src/components/checkout-main';
import usePrepareProductsForCart from 'calypso/my-sites/checkout/src/hooks/use-prepare-products-for-cart';
import { useDispatch, useSelector } from 'calypso/state';
import { getActiveAgency } from 'calypso/state/a8c-for-agencies/agency/selectors';
import { getCurrentUser, getCurrentUserLocale } from 'calypso/state/current-user/selectors';
import hasLoadedSites from 'calypso/state/selectors/has-loaded-sites';
import getSite from 'calypso/state/sites/selectors/get-site';
import { setSelectedSiteId } from 'calypso/state/ui/actions';
import ClientCheckoutError from './checkout-error';
import ClientCheckoutPlaceholder from './checkout-placeholder';
import getPurchasedWPCOMPlanSlug from './lib/get-purchased-wpcom-plan-slug';
import getSuccessRedirectUrl from './lib/get-success-redirect-url';
import PressableCheckoutBack from './pressable-checkout-back';
import usePreparedCart from './use-prepared-cart';
import type { ShoppingCartItem } from '../types';

import './style.scss';

const debug = debugFactory( 'a4a:bd-checkout' );

/**
 * A4A-BD Checkout Component using the WordPress.com checkout
 */
function BillingDragonCheckoutContent( {
	cartItems,
	withA8cLogo = true,
	siteSlug,
	planSlug,
	skipActiveCart = false,
	shouldClearCartOnSuccess = false,
}: {
	cartItems: ShoppingCartItem[];
	withA8cLogo?: boolean;
	siteSlug?: string;
	planSlug?: string;
	skipActiveCart?: boolean;
	shouldClearCartOnSuccess?: boolean;
} ) {
	const translate = useTranslate();
	const [ isFilled, setIsFilled ] = useState( false );
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const isGravatarDomain = useCalypsoIsGravatarDomain();
	const [ fillError, setFillError ] = useState< string | null >( null );
	const [ isCheckoutFormSubmitting, setIsCheckoutFormSubmitting ] = useState( false );

	const dispatch = useDispatch();
	const agency = useSelector( getActiveAgency );
	const site = useSelector( ( state ) => ( siteSlug ? getSite( state, siteSlug ) : undefined ) );
	const sitesLoaded = useSelector( hasLoadedSites );
	const siteId = site?.ID;
	const isPlanCheckout = !! planSlug;

	useEffect( () => {
		if ( siteId ) {
			dispatch( setSelectedSiteId( siteId ) );
		} else if ( ! isPlanCheckout ) {
			// Clear selected site when navigating to siteless cart checkout
			// This ensures the cart system uses the 'no-site' cart key
			dispatch( setSelectedSiteId( null ) );
		}
	}, [ dispatch, siteId, isPlanCheckout ] );

	// Use site's cart key when site exists, otherwise use 'no-site' for siteless checkout
	const cartKey = siteId || 'no-site';
	const user = useSelector( getCurrentUser );
	const { replaceProductsInCart, responseCart } = useShoppingCart( cartKey );

	// Prepared Cart Flow: the WordPress.com backend already saved the cart (`skip_active_cart=1`
	// in the URL). Load it as it is; the fill flows below must not run.
	const prepared = usePreparedCart( cartKey, skipActiveCart );
	const isReady = skipActiveCart ? prepared.isReady : isFilled;
	const error = skipActiveCart ? prepared.error : fillError;

	const {
		productsForCart,
		isLoading: areProductsPreparing,
		error: productsError,
	} = usePrepareProductsForCart( {
		cartKey,
		productAliasFromUrl: planSlug,
		purchaseId: null,
		siteSlug,
		sitelessCheckoutType: 'a4a',
	} );

	debug( '[A4A Checkout] Cart items: ', cartItems );

	// Plan Checkout Flow: This flow is used when a planSlug is provided in the URL (e.g., /checkout/:siteSlug/:planSlug).
	// It handles direct plan purchases by:
	// 1. Using usePrepareProductsForCart to convert the plan slug into products
	// 2. Adding agency metadata to the products
	// 3. Replacing the cart with the prepared products
	useEffect( () => {
		if ( skipActiveCart || ! isPlanCheckout || areProductsPreparing ) {
			return;
		}

		// Check if user has access to the site when siteSlug is provided
		if ( siteSlug && sitesLoaded && ! site ) {
			debug( '[A4A Checkout] User does not have access to site:', siteSlug );
			page( A4A_MARKETPLACE_LINK );
			return;
		}

		if ( ! agency ) {
			debug( '[A4A Checkout] Agency not loaded yet, waiting (plan checkout)...' );
			return;
		}

		if ( ! productsForCart.length || productsError ) {
			debug( '[A4A Checkout] No products created from plan slug' );
			return;
		}

		const productsWithAgency = productsForCart.map( ( product ) => ( {
			...product,
			extra: {
				...product.extra,
				agency_id: agency.id,
				isA4ADevSiteCheckout: true,
			},
		} ) );

		debug( '[A4A Checkout] Replacing cart with products from plan slug', productsWithAgency );
		replaceProductsInCart( productsWithAgency )
			.then( () => {
				debug( '[A4A Checkout] Products added to cart successfully (plan slug)' );
				setIsFilled( true );
			} )
			.catch( ( err ) => {
				debug( '[A4A Checkout] Failed to add products to cart:', err );
			} );
	}, [
		areProductsPreparing,
		agency,
		isPlanCheckout,
		productsError,
		productsForCart,
		replaceProductsInCart,
		site,
		siteSlug,
		sitesLoaded,
		skipActiveCart,
	] );

	// Cart Items Flow: This flow is used when cartItems are provided via props (the traditional A4A cart flow).
	// It handles checkout for items already in the A4A shopping cart by:
	// 1. Waiting for cartItems to be populated from the A4A cart
	// 2. Converting A4A cart items into BD cart format
	// 3. Replacing the cart with the converted products
	// This is the original flow used when users add items to their cart first, then navigate to checkout.
	useEffect( () => {
		if ( skipActiveCart || isPlanCheckout ) {
			return;
		}

		// Skip if we're already ready
		if ( isFilled ) {
			debug( '[A4A Checkout] Already ready' );
			return;
		}

		// Ensure agency is loaded before proceeding
		if ( ! agency ) {
			debug( '[A4A Checkout] Agency not loaded yet, waiting...' );
			return;
		}

		// Wait for cartItems to be populated
		if ( ! cartItems || cartItems.length === 0 ) {
			debug( '[A4A Checkout] Cart items not loaded yet, waiting...' );
			// Reset error state when waiting for cart items
			if ( fillError ) {
				setFillError( null );
			}
			return;
		}

		debug( '[A4A Checkout] Cart items inside useEffect: ', cartItems );

		const productsToAdd = cartItems.flatMap( ( product ) => {
			const productQuantity = product.quantity > 0 ? product.quantity : 1;

			let cartItemIndex = 0;
			// Add each product separately instead of using volume
			// This ensures each site gets the correct tier pricing
			return Array.from( { length: productQuantity }, () => {
				const product_cart = {
					// When using the wpcom checkout we use alternative a4a-specific billing product ids for wpcom and jetpack products.
					product_id: product.alternative_product_id || product.product_id,
					product_slug: product.slug,
					extra: {
						isA4ASitelessCheckout: true,
						agency_id: agency.id,
						cart_item_index: cartItemIndex++,
						// The checkout shows a product's licenses as one line.
						mergeIdenticalItems: true,
						...( product.site_domain ? { a4a_pressable_site_domain: product.site_domain } : {} ),
					},
				};
				debug( '[A4A Checkout] Processing product to add: ', product_cart );
				return createRequestCartProduct( product_cart );
			} );
		} );

		debug( '[A4A Checkout] Products to add', productsToAdd );

		// Replace products in cart
		if ( productsToAdd.length > 0 ) {
			replaceProductsInCart( productsToAdd )
				.then( () => {
					debug( '[A4A Checkout] Products added to cart successfully' );
					debug( '[A4A Checkout] Cart', responseCart );
					setIsFilled( true );
				} )
				.catch( ( err ) => {
					debug( '[A4A Checkout] Failed to add products to cart:', err );
					setFillError( 'Failed to add products to cart' );
				} );
		} else {
			debug( '[A4A Checkout] No matching products found to add to cart' );
			setFillError( 'Could not find the requested products' );
		}
	}, [
		isFilled,
		fillError,
		replaceProductsInCart,
		responseCart,
		agency,
		cartItems,
		isPlanCheckout,
		skipActiveCart,
	] );

	// Debugging: Set a timeout to force showing the checkout after 2 seconds
	// Todo: This was reduced from 10 seconds to 2 seconds to check if it works well. Better UX.
	// A prepared cart is shown only once it has loaded and been checked, so no forcing there.
	useEffect( () => {
		if ( skipActiveCart || isFilled || fillError ) {
			return;
		}

		const timeoutId = setTimeout( () => {
			debug( '[A4A Checkout] Timeout reached, showing checkout anyway' );
			setIsFilled( true );
		}, 2000 );

		return () => clearTimeout( timeoutId );
	}, [ skipActiveCart, isFilled, fillError ] );

	// An error is checked first: a prepared cart that failed is never ready, and there is no
	// timeout to force the checkout open, so the placeholder would otherwise show forever.
	if ( error ) {
		return <ClientCheckoutError title={ translate( 'Error' ) } message={ error } />;
	}

	if ( ! isReady ) {
		return <ClientCheckoutPlaceholder />;
	}

	const extra = responseCart.products[ 0 ]?.extra;
	const pressableExtra =
		skipActiveCart &&
		! isPlanCheckout &&
		extra &&
		agency &&
		Number( extra.agency_id ) === agency.id &&
		'pressableCancelUrl' in extra
			? extra
			: undefined;
	const successUrl =
		typeof pressableExtra?.afterPurchaseUrl === 'string'
			? pressableExtra.afterPurchaseUrl
			: undefined;
	const cancelUrl =
		typeof pressableExtra?.pressableCancelUrl === 'string'
			? pressableExtra.pressableCancelUrl
			: undefined;

	return (
		<div className="client-checkout-v2">
			{ ( withA8cLogo || cancelUrl ) && (
				<div
					className={
						cancelUrl ? 'client-checkout-v2-pressable-top-bar' : 'client-checkout-v2__top-bar'
					}
				>
					{ cancelUrl && (
						<PressableCheckoutBack
							cancelUrl={ cancelUrl }
							isFormSubmitting={ isCheckoutFormSubmitting }
						/>
					) }
					{ withA8cLogo && (
						<div className="client-checkout-v2__top-bar-logo">
							<A4ALogo full size={ 14 } />
						</div>
					) }
				</div>
			) }
			<CheckoutMain
				cartKey={ cartKey }
				user={ user }
				sitelessCheckoutType="a4a"
				getCheckoutUrl={ getCalypsoCheckoutUrl }
				pendingPageOrigin={ getCalypsoPendingPageOrigin( 'a4a' ) }
				signupFlow={ signupFlow }
				isGravatarDomain={ isGravatarDomain }
				redirectTo={
					successUrl ??
					getSuccessRedirectUrl(
						window.location.origin,
						shouldClearCartOnSuccess && ! isPlanCheckout,
						isPlanCheckout ? null : getPurchasedWPCOMPlanSlug( cartItems )
					)
				}
				customizedPreviousPath="/marketplace"
				onFormSubmittingChange={ cancelUrl ? setIsCheckoutFormSubmitting : undefined }
				siteSlug={ siteSlug ?? '' }
				siteId={ siteId ?? 0 }
			/>
		</div>
	);
}

export default function BillingDragonCheckout( {
	cartItems,
	withA8cLogo = true,
	siteSlug,
	planSlug,
	skipActiveCart = false,
	shouldClearCartOnSuccess = false,
}: {
	cartItems: ShoppingCartItem[];
	withA8cLogo?: boolean;
	siteSlug?: string;
	planSlug?: string;
	skipActiveCart?: boolean;
	shouldClearCartOnSuccess?: boolean;
} ) {
	const translate = useTranslate();
	const locale = useSelector( getCurrentUserLocale );

	return (
		<CheckoutErrorBoundary
			errorMessage={ translate( 'Sorry, there was an error loading the checkout page.' ) }
		>
			<CheckoutQueryClientProvider>
				<CalypsoShoppingCartProvider shouldShowPersistentErrors>
					<CartMessageCleanup />
					<StripeHookProvider
						fetchStripeConfiguration={ fetchStripeConfiguration }
						locale={ locale }
					>
						<BillingDragonCheckoutContent
							cartItems={ cartItems }
							withA8cLogo={ withA8cLogo }
							siteSlug={ siteSlug }
							planSlug={ planSlug }
							skipActiveCart={ skipActiveCart }
							shouldClearCartOnSuccess={ shouldClearCartOnSuccess }
						/>
					</StripeHookProvider>
				</CalypsoShoppingCartProvider>
			</CheckoutQueryClientProvider>
		</CheckoutErrorBoundary>
	);
}
