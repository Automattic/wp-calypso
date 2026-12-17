import { activeAgencyQuery, agencyProductsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalHeading as Heading } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import FullscreenPage from '../../../agency/components/fullscreen-page';
import { useCartLines } from '../../../agency/products/hooks/use-cart-lines';
import { useShoppingCart } from '../../../agency/products/hooks/use-shopping-cart';
import { getCheckoutUrl, getLegacyCheckoutUrl } from '../../../agency/products/utils/checkout-url';
import ReferralEmailPreviewModal from '../../../agency/referral-checkout/components/email-preview-modal';
import {
	EmptyCartNotice,
	MissingSitePlanNotice,
} from '../../../agency/referral-checkout/components/referral-checkout-notices';
import ReferralSummary from '../../../agency/referral-checkout/components/referral-checkout-summary';
import RequestClientPaymentForm from '../../../agency/referral-checkout/components/request-form';
import { useDevSiteReferral } from '../../../agency/referral-checkout/hooks/use-dev-site-referral';
import { useRequestClientPayment } from '../../../agency/referral-checkout/hooks/use-request-client-payment';
import { getReferralLogoPreviewUrl } from '../../../agency/referral-checkout/utils';
import { useTermPricing } from '../../../agency/term-pricing/hooks/use-term-pricing';
import { MARKETPLACE_PRODUCTS_ROUTE } from '../../../agency/utils/marketplace-paths';
import { useAnalytics } from '../../../app/analytics';
import { useAuth } from '../../../app/auth';
import { Notice } from '../../../components/notice';
import { referralCheckoutRoute } from './route';
import '../../../agency/referral-checkout/style.scss';

/**
 * Asks a client to pay for the referral cart, or for the plan of one of the
 * agency's development sites. Takes the whole screen like the WordPress.com
 * checkout a paid cart goes to, with a Back link to the page it was opened from.
 */
export default function ReferralCheckoutScreen() {
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();
	const { from, referral_blog_id: referralBlogId } = referralCheckoutRoute.useSearch();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;
	const { data: products } = useQuery( agencyProductsQuery( agencyId ) );
	const { termPricing: savedTerm } = useTermPricing();
	const { items: cartItems } = useShoppingCart( 'referral' );
	const devSite = useDevSiteReferral( agencyId, referralBlogId, products ?? [] );
	const termPricing = devSite.term ?? savedTerm;

	const cart = useCartLines( {
		items: referralBlogId ? devSite.items : cartItems,
		products: products ?? [],
		term: termPricing,
		isReferralMode: true,
	} );
	const profileLogoUrl = agency?.profile?.company_details?.logo_url || null;
	const lastReferralLogoUrl = agency?.referrals_logo || null;
	const request = useRequestClientPayment( {
		agencyId,
		lines: cart.lines,
		term: termPricing,
		profileLogoUrl,
		lastReferralLogoUrl,
		license: devSite.license,
	} );

	const [ preview, setPreview ] = useState< { logoUrl?: string } | null >( null );
	const openPreview = async () => {
		recordTracksEvent( 'calypso_a4a_client_referral_email_preview_click' );
		setPreview( { logoUrl: await getReferralLogoPreviewUrl( request.logo ) } );
	};

	const backTo = from ?? MARKETPLACE_PRODUCTS_ROUTE;

	const isSiteLoading = !! referralBlogId && devSite.isLoading;
	// A cart of free products needs no client, so the agency takes it through its own checkout.
	const isFreeOnly =
		! referralBlogId &&
		cart.lines.length > 0 &&
		cart.lines.every( ( line ) => line.priceInfo.isFree );
	const checkoutLines = cart.lines.map( ( { product, item } ) => ( {
		product,
		quantity: item.quantity,
	} ) );
	const checkoutUrl =
		agency?.billing_system === 'legacy'
			? getLegacyCheckoutUrl( checkoutLines )
			: getCheckoutUrl( checkoutLines, {
					term: termPricing,
					cart: 'referral',
				} );

	let notice = null;
	if ( referralBlogId && devSite.isMissing ) {
		notice = <MissingSitePlanNotice backTo={ backTo } />;
	} else if ( cart.lines.length === 0 && ! isSiteLoading ) {
		notice = <EmptyCartNotice backTo={ backTo } />;
	}

	return (
		<FullscreenPage backTo={ backTo }>
			{ notice ?? (
				<div className="referral-checkout__body">
					<Stack direction="column" gap="xl" className="referral-checkout__main">
						<Heading level={ 1 } size={ 28 } weight={ 500 }>
							{ __( 'Request client payment' ) }
						</Heading>
						{ isFreeOnly ? (
							<Notice variant="info">
								{ __(
									'Because your referral includes only free products, you can assign them immediately after purchase — no client payment or approval required.'
								) }
							</Notice>
						) : (
							<RequestClientPaymentForm
								email={ request.email }
								emailError={ request.emailError }
								message={ request.message }
								logo={ request.logo }
								profileLogoUrl={ profileLogoUrl }
								lastReferralLogoUrl={ lastReferralLogoUrl }
								onEmailChange={ request.onEmailChange }
								onMessageChange={ request.onMessageChange }
								onLogoChange={ request.onLogoChange }
							/>
						) }
					</Stack>
					<aside className="referral-checkout__aside">
						<ReferralSummary
							lines={ cart.lines }
							siteUrl={ devSite.license?.siteUrl }
							currency={ cart.currency }
							term={ termPricing }
							total={ cart.total }
							commission={ cart.commission }
							isLoading={ isSiteLoading }
							isTotalReady={ cart.isTotalReady && ! isSiteLoading }
							isFreeOnly={ isFreeOnly }
							checkoutUrl={ checkoutUrl }
							isUserUnverified={ ! user.email_verified }
							canSend={ request.canSend && ! isSiteLoading }
							canCopy={ request.canCopy && ! isSiteLoading }
							isBusy={ request.isBusy }
							onSend={ request.send }
							onCopy={ request.copy }
							onCheckout={ () =>
								recordTracksEvent(
									'calypso_a4a_marketplace_referral_checkout_free_purchase_click',
									{
										term_pricing: termPricing,
									}
								)
							}
							onPreview={ openPreview }
						/>
					</aside>
				</div>
			) }
			{ preview && (
				<ReferralEmailPreviewModal
					agencyId={ agencyId }
					productIds={ request.productIds }
					greetingLine={ request.message.trim() }
					logoUrl={ preview.logoUrl }
					term={ termPricing }
					onClose={ () => setPreview( null ) }
				/>
			) }
		</FullscreenPage>
	);
}
