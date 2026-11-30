import { fetchStripeConfiguration } from '@automattic/api-core';
import { StripeHookProvider } from '@automattic/calypso-stripe';
import { CheckoutErrorBoundary } from '@automattic/composite-checkout';
import { useTranslate } from 'i18n-calypso';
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
import {
	getCurrentUser,
	getCurrentUserLocale,
	isUserLoggedIn,
} from 'calypso/state/current-user/selectors';
import ClientCheckoutV2Error from '../../checkout-v2-error';
import ClientCheckoutV2Placeholder from '../../checkout-v2-placeholder';
import useClientCheckout from '../../hooks/use-client-checkout';
import getClientCheckoutRedirectUrl from '../../lib/get-client-checkout-redirect-url';

const EXPRESS_CHECKOUT_REDIRECT_URL = 'https://agencies.automattic.com/client/subscriptions';

function ClientExpressCheckoutContent() {
	const cartKey = useCartKey();
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const isGravatarDomain = useCalypsoIsGravatarDomain();
	const user = useSelector( getCurrentUser );
	const translate = useTranslate();
	const userLoggedIn = useSelector( isUserLoggedIn );

	const { isReady, error, wpcomHostingProductSlug } = useClientCheckout( {
		expressMode: ! userLoggedIn,
	} );

	if ( ! isReady ) {
		return <ClientCheckoutV2Placeholder />;
	}

	if ( error ) {
		return <ClientCheckoutV2Error title={ translate( 'Error' ) } message={ error } />;
	}

	const redirectTo = getClientCheckoutRedirectUrl(
		EXPRESS_CHECKOUT_REDIRECT_URL,
		wpcomHostingProductSlug
	);

	return (
		<CheckoutMain
			cartKey={ cartKey }
			user={ user }
			sitelessCheckoutType="a4a"
			getCheckoutUrl={ getCalypsoCheckoutUrl }
			pendingPageOrigin={ getCalypsoPendingPageOrigin( 'a4a' ) }
			signupFlow={ signupFlow }
			isGravatarDomain={ isGravatarDomain }
			redirectTo={ redirectTo }
			customizedPreviousPath={ EXPRESS_CHECKOUT_REDIRECT_URL }
			isLoggedOutCart={ ! userLoggedIn }
			siteSlug=""
			siteId={ 0 }
		/>
	);
}

export default function ClientExpressCheckout() {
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
						<ClientExpressCheckoutContent />
					</StripeHookProvider>
				</CalypsoShoppingCartProvider>
			</CheckoutQueryClientProvider>
		</CheckoutErrorBoundary>
	);
}
