import { fetchStripeConfiguration } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { StripeHookProvider } from '@automattic/calypso-stripe';
import { CheckoutErrorBoundary } from '@automattic/composite-checkout';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import { logToLogstash } from 'calypso/lib/logstash';
import Recaptcha from 'calypso/signup/recaptcha';
import { useSelector } from 'calypso/state';
import { getCurrentUser, getCurrentUserLocale } from 'calypso/state/current-user/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import CalypsoCheckoutMain from './calypso-checkout-main';
import { getCalypsoCheckoutUrl, getCalypsoPendingPageOrigin } from './calypso-checkout-return-urls';
import {
	useCalypsoCheckoutSignupFlow,
	useCalypsoIsGravatarDomain,
} from './calypso-checkout-signup-flow';
import CalypsoShoppingCartProvider from './calypso-shopping-cart-provider';
import CheckoutQueryClientProvider from './checkout-query-client-provider';
import { getCheckoutRedesignPreview } from './src/components/checkout-redesign';
import { getSamplePreview } from './src/components/claim-preview/sample-previews';
import { logStashLoadErrorEvent } from './src/lib/analytics';
import useCartKey from './use-cart-key';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

const logCheckoutError = ( error: Error ) => {
	logStashLoadErrorEvent( 'checkout_system_decider', error );
};

export default function CheckoutMainWrapper( {
	productAliasFromUrl,
	productSourceFromUrl,
	aiSessionIdFromUrl,
	purchaseId,
	selectedFeature,
	couponCode,
	isComingFromUpsell,
	plan,
	selectedSite,
	redirectTo,
	sitelessCheckoutType,
	isLoggedOutCart,
	isNoSiteCart,
	isGiftPurchase,
	jetpackSiteSlug,
	jetpackPurchaseToken,
	isUserComingFromLoginForm,
	connectAfterCheckout,
	fromSiteSlug,
	adminUrl,
	claimPreviewId,
}: {
	productAliasFromUrl?: string;
	productSourceFromUrl?: string;
	aiSessionIdFromUrl?: string;
	purchaseId?: number;
	selectedFeature?: string;
	couponCode?: string;
	isComingFromUpsell?: boolean;
	plan?: string;
	selectedSite?: { slug?: string };
	redirectTo?: string;
	sitelessCheckoutType: SitelessCheckoutType;
	isLoggedOutCart?: boolean;
	isNoSiteCart?: boolean;
	isGiftPurchase?: boolean;
	jetpackSiteSlug?: string;
	jetpackPurchaseToken?: string;
	isUserComingFromLoginForm?: boolean;
	connectAfterCheckout?: boolean;
	/**
	 * `fromSiteSlug` is the Jetpack site slug passed from the site via url query arg (into
	 * checkout), for use cases when the site slug cannot be retrieved from state, ie- when there
	 * is not a site in context, such as in siteless checkout. As opposed to `siteSlug` which is
	 * the site slug present when the site is in context (ie- when site is connected and user is
	 * logged in).
	 */
	fromSiteSlug?: string;
	adminUrl?: string;
	claimPreviewId?: number;
} ) {
	const translate = useTranslate();
	const locale = useSelector( getCurrentUserLocale );
	const selectedSiteId = useSelector( getSelectedSiteId ) ?? undefined;
	const cartKey = useCartKey();
	// The host reads the redesign preview from its URL; checkout doesn't.
	const [ checkoutRedesignPreview ] = useState( () =>
		getCheckoutRedesignPreview( window.location.search )
	);
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const isGravatarDomain = useCalypsoIsGravatarDomain();
	const user = useSelector( getCurrentUser );

	useEffect( () => {
		window.scrollTo( 0, 0 );
	}, [] );

	useEffect( () => {
		if ( productAliasFromUrl ) {
			logToLogstash( {
				feature: 'calypso_client',
				message: 'CheckoutMainWrapper saw productSlug to add',
				severity: config( 'env_id' ) === 'production' ? 'info' : 'debug',
				extra: {
					productSlug: productAliasFromUrl,
				},
			} );
		}
	}, [ productAliasFromUrl ] );

	let siteSlug = selectedSite?.slug;

	if ( ! siteSlug ) {
		siteSlug = 'no-site';

		/*
		 * As Gifting purchases are for sites, we avoid to use no-user.
		 */
		if ( ( ! isGiftPurchase && isLoggedOutCart ) || isNoSiteCart ) {
			siteSlug = 'no-user';
		}
	}

	return (
		<>
			<CheckoutErrorBoundary
				errorMessage={ translate( 'Sorry, there was an error loading this page.' ) }
				onError={ logCheckoutError }
			>
				<CheckoutQueryClientProvider>
					<CalypsoShoppingCartProvider shouldShowPersistentErrors>
						<StripeHookProvider
							fetchStripeConfiguration={ fetchStripeConfiguration }
							locale={ locale }
						>
							<CalypsoCheckoutMain
								checkoutRedesignPreview={ checkoutRedesignPreview }
								cartKey={ cartKey }
								user={ user }
								siteSlug={ siteSlug }
								siteId={ selectedSiteId }
								productAliasFromUrl={ productAliasFromUrl }
								productSourceFromUrl={ productSourceFromUrl }
								aiSessionIdFromUrl={ aiSessionIdFromUrl }
								purchaseId={ purchaseId }
								couponCode={ couponCode }
								redirectTo={ redirectTo }
								feature={ selectedFeature }
								plan={ plan }
								isComingFromUpsell={ isComingFromUpsell }
								sitelessCheckoutType={ sitelessCheckoutType }
								getCheckoutUrl={ getCalypsoCheckoutUrl }
								pendingPageOrigin={ getCalypsoPendingPageOrigin( sitelessCheckoutType ) }
								signupFlow={ signupFlow }
								isGravatarDomain={ isGravatarDomain }
								isLoggedOutCart={ isLoggedOutCart }
								isNoSiteCart={ isNoSiteCart }
								isGiftPurchase={ isGiftPurchase }
								jetpackSiteSlug={ jetpackSiteSlug }
								jetpackPurchaseToken={ jetpackPurchaseToken }
								isUserComingFromLoginForm={ isUserComingFromLoginForm }
								connectAfterCheckout={ connectAfterCheckout }
								fromSiteSlug={ fromSiteSlug }
								adminUrl={ adminUrl }
								claimPreviewId={ claimPreviewId }
								samplePreview={
									config( 'env_id' ) === 'production'
										? undefined
										: getSamplePreview( claimPreviewId )
								}
							/>
						</StripeHookProvider>
					</CalypsoShoppingCartProvider>
				</CheckoutQueryClientProvider>
			</CheckoutErrorBoundary>
			{ isLoggedOutCart && <Recaptcha badgePosition="bottomright" /> }
		</>
	);
}
