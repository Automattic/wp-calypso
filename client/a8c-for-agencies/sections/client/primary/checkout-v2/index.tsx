import { fetchStripeConfiguration } from '@automattic/api-core';
import { StripeHookProvider } from '@automattic/calypso-stripe';
import { CheckoutErrorBoundary } from '@automattic/composite-checkout';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import A4ALogo from 'calypso/a8c-for-agencies/components/a4a-logo';
import PressableCheckoutBack from 'calypso/a8c-for-agencies/sections/marketplace/billing-dragon-checkout/pressable-checkout-back';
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
import CheckoutMain from 'calypso/my-sites/checkout/src/components/checkout-main';
import useCartKey from 'calypso/my-sites/checkout/use-cart-key';
import { useSelector } from 'calypso/state';
import { getCurrentUser, getCurrentUserLocale } from 'calypso/state/current-user/selectors';
import ClientCheckoutV2Error from '../../checkout-v2-error';
import ClientCheckoutV2Placeholder from '../../checkout-v2-placeholder';
import useClientCheckout from '../../hooks/use-client-checkout';
import getClientCheckoutRedirectUrl from '../../lib/get-client-checkout-redirect-url';

import './style.scss';

/**
 * Client Checkout Component using the WordPress.com checkout
 */
function ClientCheckoutContent( { skipActiveCart }: { skipActiveCart: boolean } ) {
	const cartKey = useCartKey();
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const isGravatarDomain = useCalypsoIsGravatarDomain();
	const user = useSelector( getCurrentUser );
	const translate = useTranslate();
	const [ isCheckoutFormSubmitting, setIsCheckoutFormSubmitting ] = useState( false );

	const {
		isReady,
		error,
		emailMismatchWithReferralClient,
		referral,
		wpcomHostingProductSlug,
		preparedCartContext,
		products,
	} = useClientCheckout( { expressMode: false, skipActiveCart } );

	const subscriptionsUrl = window.location.origin + '/client/subscriptions';
	const redirectTo = getClientCheckoutRedirectUrl( subscriptionsUrl, wpcomHostingProductSlug );

	if (
		emailMismatchWithReferralClient &&
		referral?.client?.email &&
		( skipActiveCart || isReady )
	) {
		return (
			<ClientCheckoutV2Error
				title={ translate( 'Permission denied' ) }
				message={ translate(
					'This referral is not intended for your account. Please make sure you sign in using {{b}}%(referralEmail)s{{/b}}.',
					{
						args: {
							referralEmail: referral?.client?.email,
						},
						components: {
							b: <b />,
						},
						comment: '%(referralEmail)s is the email of the referral client.',
					}
				) }
			/>
		);
	}

	if ( error ) {
		return <ClientCheckoutV2Error title={ translate( 'Error' ) } message={ error } />;
	}
	if ( ! isReady ) {
		return <ClientCheckoutV2Placeholder />;
	}

	const extra = skipActiveCart && preparedCartContext ? products[ 0 ]?.extra : undefined;
	const successUrl =
		typeof extra?.afterPurchaseUrl === 'string' ? extra.afterPurchaseUrl : undefined;
	const cancelUrl =
		extra && 'pressableCancelUrl' in extra && typeof extra.pressableCancelUrl === 'string'
			? extra.pressableCancelUrl
			: undefined;

	return (
		<div className="client-checkout-v2">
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
				<div className="client-checkout-v2__top-bar-logo">
					<A4ALogo full size={ 14 } />
				</div>
			</div>
			<CheckoutMain
				cartKey={ cartKey }
				user={ user }
				sitelessCheckoutType="a4a"
				getCheckoutUrl={ getCalypsoCheckoutUrl }
				pendingPageOrigin={ getCalypsoPendingPageOrigin( 'a4a' ) }
				signupFlow={ signupFlow }
				isGravatarDomain={ isGravatarDomain }
				redirectTo={ successUrl ?? redirectTo }
				customizedPreviousPath="/client/subscriptions"
				onFormSubmittingChange={ cancelUrl ? setIsCheckoutFormSubmitting : undefined }
				siteSlug=""
				siteId={ 0 }
			/>
		</div>
	);
}

export default function ClientCheckoutV2( {
	skipActiveCart = false,
}: {
	skipActiveCart?: boolean;
} ) {
	const translate = useTranslate();
	const locale = useSelector( getCurrentUserLocale );

	return (
		<CheckoutErrorBoundary
			errorMessage={ translate( 'Sorry, there was an error loading the checkout page.' ) }
		>
			<CheckoutQueryClientProvider>
				<CalypsoShoppingCartProvider shouldShowPersistentErrors>
					<StripeHookProvider
						fetchStripeConfiguration={ fetchStripeConfiguration }
						locale={ locale }
					>
						<ClientCheckoutContent skipActiveCart={ skipActiveCart } />
					</StripeHookProvider>
				</CalypsoShoppingCartProvider>
			</CheckoutQueryClientProvider>
		</CheckoutErrorBoundary>
	);
}
