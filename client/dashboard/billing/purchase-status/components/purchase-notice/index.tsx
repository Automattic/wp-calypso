import { DomainProductSlugs, DotcomPlans, WooHostedPlans } from '@automattic/api-core';
import {
	purchaseQuery,
	sitePurchasesQuery,
	siteBySlugQuery,
	userPreferenceMutation,
	userPreferenceQuery,
	setDelayedDowngradeMutation,
} from '@automattic/api-queries';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { differenceInCalendarDays } from 'date-fns';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { useConsumeSearchParams } from '../../../../app/hooks/use-consume-search-params';
import { useLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingPurchasePaymentMethodChangeRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import { billingPurchaseRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import Notice, {
	NoticeActionButton,
	RouterNoticeActionLinkButton,
} from '../../../../components/notice';
import {
	PlanExpiryNotice,
	hasPlanExpiryNotice,
	isEligibleForPlanExpiryNotice,
} from '../../../../components/plan-expiry-notice';
import RouterLink from '../../../../components/router-link';
import { wpcomLink } from '../../../../utils/link';
import {
	isExpiredOrRemoved,
	isRemoved,
	isIncludedWithPlan,
	isOneTimePurchase,
	isCloseToExpiration,
	isRecentMonthlyPurchase,
	needsToRenewSoon,
	creditCardExpiresBeforeSubscription,
	creditCardHasAlreadyExpired,
	getRenewalUrlFromPurchase,
	isAkismetFreeProduct,
} from '../../../../utils/purchase';
import {
	getPlanChangeReturnUrls,
	getSitePurchaseUpgradeUrl,
	getUpgradedPurchaseRedirectUrl,
	getWpcomPlanChangeUrl,
} from '../../../../utils/site-url';
import { getDelayedDowngradeNotice } from '../../utils/get-delayed-downgrade-notice';
import { CancellationOfferNotice } from '../cancellation-offer-notice';
import {
	OtherRenewablePurchasesNotice,
	shouldShowOtherRenewablePurchasesNotice,
} from '../other-renewable-purchases-notice';
import { PartnerManagedNotice } from '../partner-managed-notice';
import { PurchaseCancelledNotice } from '../purchase-cancelled-notice';
import { PurchaseExpiringNotice, shouldShowExpiringNotice } from '../purchase-expiring-notice';
import { RenewNoticeAction, shouldShowRenewNoticeAction } from '../renew-notice-action';
import type { Purchase } from '@automattic/api-core';

// One-shot flags from the redirects that land here. They leave the URL on arrival, so a refresh or
// Back doesn't show their notices again.
const NOTICE_FLAGS = [
	'upgraded',
	'cancelled',
	'downgraded',
	'free_month',
	'plan_changed',
	'delayed_downgrade_scheduled',
] as const;
const NOTICE_PARAMS = [ ...NOTICE_FLAGS, 'intent' ] as const;

export function PurchaseNotice( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const locale = useLocale();
	const { recordTracksEvent } = useAnalytics();
	const hasEnTranslation = useHasEnTranslation();
	const { refunded } = billingPurchaseRoute.useSearch();
	const router = useRouter();
	const {
		upgraded,
		cancelled,
		downgraded,
		free_month,
		plan_changed,
		delayed_downgrade_scheduled,
		intent,
	} = useConsumeSearchParams( NOTICE_PARAMS, {
		when: ( params ) => NOTICE_FLAGS.some( ( flag ) => params[ flag ] === 'true' ),
	} );
	// Show the transient cancelled success notice once after a cancel redirects
	// here. The URL search param is cleared immediately so that a refresh / back
	// navigation falls through to the regular expiring notice.
	const [ showCancelledNotice, setShowCancelledNotice ] = useState( cancelled === 'true' );
	// Turning auto-renew back on, from the notice or the toggle, undoes the cancel it reports.
	if ( showCancelledNotice && purchase.is_auto_renew_enabled ) {
		setShowCancelledNotice( false );
	}
	const [ cancelledIntent ] = useState( () =>
		cancelled === 'true' && intent === 'auto-renew' ? ( 'auto-renew' as const ) : undefined
	);
	const [ showDowngradedNotice, setShowDowngradedNotice ] = useState( downgraded === 'true' );
	const [ showFreeMonthNotice, setShowFreeMonthNotice ] = useState( free_month === 'true' );
	// Transient success notice shown after a change-plan checkout (upgrade or
	// downgrade) redirects back here with `?plan_changed=true`. The param is
	// stripped immediately so it doesn't survive a refresh or back navigation.
	// Suppress the plan-changed notice when a delayed-downgrade notice is also
	// present: plan_changed=true comes from the redirect_to template and is a
	// red herring in that flow — the delayed-downgrade notice is the right one.
	const [ showPlanChangedNotice, setShowPlanChangedNotice ] = useState(
		plan_changed === 'true' && delayed_downgrade_scheduled !== 'true'
	);
	const { mutate: cancelDelayedDowngrade, isPending: isCancellingDelayedDowngrade } = useMutation(
		withSnackbar( setDelayedDowngradeMutation(), {
			success: __( 'Your scheduled downgrade has been cancelled.' ),
			error: __(
				'There was a problem cancelling your scheduled downgrade. Please try again later or contact support.'
			),
		} )
	);
	const { data: purchaseAttachedTo } = useQuery( {
		...purchaseQuery( purchase.attached_to_purchase_id ?? 0 ),
		enabled: Boolean( purchase.attached_to_purchase_id ),
	} );
	const { data: sitePurchases } = useQuery( {
		...sitePurchasesQuery( purchase.blog_id ?? 0 ),
	} );
	const { data: site } = useQuery( {
		...siteBySlugQuery( purchase.site_slug ?? '' ),
		enabled: Boolean( purchase.site_slug ) && ! purchase.is_attached_to_holding_site,
	} );
	const isDomainWithoutSite = Boolean( site?.options?.is_domain_only && purchase.is_domain );
	// Site admins also get other users' purchases on the site, which checkout won't renew for them.
	const renewableSitePurchases = sitePurchases?.filter(
		( sitePurchase ) =>
			String( sitePurchase.user_id ) === String( user.ID ) && needsToRenewSoon( sitePurchase )
	);

	const { data: isDismissedPersisted } = useSuspenseQuery(
		userPreferenceQuery( `cancellation-offer-accepted-notice-dismissed-${ purchase.ID }` )
	);
	const { mutate: updateDismissed, isPending: isDismissing } = useMutation(
		userPreferenceMutation( `cancellation-offer-accepted-notice-dismissed-${ purchase.ID }` )
	);
	const shouldShowCancellationNotice =
		purchase.should_show_cancellation_offer_notice && ! isDismissedPersisted && ! isDismissing;
	const cancellationOfferNotice = shouldShowCancellationNotice ? (
		<CancellationOfferNotice
			purchase={ purchase }
			onClose={ () => {
				updateDismissed( new Date().toISOString() );
			} }
		/>
	) : null;

	const [ showUpgradedNotice, setShowUpgradedNotice ] = useState( upgraded === 'true' );

	// Transient cancelled success notice — suppresses every other notice until
	// dismissed, refreshed, or navigated-away-and-back. Gated on the
	// `?cancelled=true` search param set by the cancel redirect.
	if ( showCancelledNotice ) {
		return (
			<PurchaseCancelledNotice
				purchase={ purchase }
				site={ site }
				intent={ cancelledIntent }
				onClose={ () => setShowCancelledNotice( false ) }
			/>
		);
	}

	if ( showDowngradedNotice ) {
		return (
			<Notice variant="success" onClose={ () => setShowDowngradedNotice( false ) }>
				{ __( 'You\u2019ve switched to monthly billing.' ) }
			</Notice>
		);
	}

	if ( showFreeMonthNotice ) {
		return (
			<Notice variant="success" onClose={ () => setShowFreeMonthNotice( false ) }>
				{ __( 'Your free month is added to your account! Enjoy!' ) }
			</Notice>
		);
	}

	if ( showPlanChangedNotice ) {
		return (
			<Notice variant="success" onClose={ () => setShowPlanChangedNotice( false ) }>
				{ sprintf(
					// translators: %s is the name of the plan, e.g. "WordPress.com Personal"
					__( 'Your plan has been updated to %s.' ),
					purchase.product_name
				) }
			</Notice>
		);
	}

	const delayedDowngradeNotice = getDelayedDowngradeNotice( purchase, locale, hasEnTranslation );
	if ( delayedDowngradeNotice ) {
		return (
			<Notice
				variant="warning"
				actions={
					<>
						{ delayedDowngradeNotice.isRetryingRenewal && (
							<RouterNoticeActionLinkButton
								variant="solid"
								to={ billingPurchasePaymentMethodChangeRoute.fullPath }
								params={ { purchaseId: purchase.ID } }
								onClick={ () =>
									recordTracksEvent(
										'calypso_purchases_delayed_downgrade_update_payment_method_click',
										{ purchase_id: purchase.ID }
									)
								}
							>
								{ __( 'Update payment method' ) }
							</RouterNoticeActionLinkButton>
						) }
						<NoticeActionButton
							variant="outline"
							onClick={ () => {
								recordTracksEvent( 'calypso_purchases_cancel_delayed_downgrade_click', {
									purchase_id: purchase.ID,
								} );
								cancelDelayedDowngrade( { purchaseId: purchase.ID, enabled: false } );
							} }
							disabled={ isCancellingDelayedDowngrade }
							loading={ isCancellingDelayedDowngrade }
						>
							{ __( 'Cancel downgrade' ) }
						</NoticeActionButton>
					</>
				}
			>
				{ delayedDowngradeNotice.message }
			</Notice>
		);
	}

	if ( showUpgradedNotice ) {
		return (
			<Notice variant="success" onClose={ () => setShowUpgradedNotice( false ) }>
				{ __( 'Thank you for your purchase. Your site has been upgraded.' ) }
			</Notice>
		);
	}

	if ( purchase.async_pending_payment_block_is_set ) {
		return <AsyncPendingNotice />;
	}

	if ( purchase.product_slug === DomainProductSlugs.TRANSFER_IN ) {
		return null;
	}

	if ( purchase.is_trial_plan ) {
		return <TrialNotice purchase={ purchase } />;
	}

	if ( purchase.is_locked && purchase.is_iap_purchase ) {
		return <InAppPurchaseNotice purchase={ purchase } />;
	}

	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return <NonProductOwnerNotice />;
	}

	if ( purchase.product_slug === 'concierge-session' && isExpiredOrRemoved( purchase ) ) {
		return <ConciergeConsumedNotice />;
	}

	// Takes precedence over every notice below, including the expiry ones: those
	// all push the customer toward a renewal or a payment method that the partner
	// controls rather than WordPress.com.
	if ( purchase.is_partner_managed ) {
		return <PartnerManagedNotice purchase={ purchase } />;
	}

	// A plan that is expiring, expired, or otherwise at risk of not renewing
	// takes precedence over everything below: it is the one thing on this page
	// that needs the customer to act.
	if ( hasPlanExpiryNotice( purchase ) ) {
		return (
			<PlanExpiryNotice
				purchase={ purchase }
				addPaymentMethodUrl={
					router.buildLocation( {
						to: billingPurchasePaymentMethodChangeRoute.fullPath,
						params: { purchaseId: purchase.ID },
					} ).href
				}
				viewOtherPlansUrl={ getWpcomPlanChangeUrl( purchase, getPlanChangeReturnUrls( purchase ) ) }
				locale={ locale }
				surface="dashboard-purchase-settings"
				recordTracksEvent={ recordTracksEvent }
			/>
		);
	}

	if (
		shouldShowOtherRenewablePurchasesNotice(
			purchase,
			purchaseAttachedTo,
			renewableSitePurchases ?? []
		)
	) {
		return (
			<OtherRenewablePurchasesNotice
				purchase={ purchase }
				purchaseAttachedTo={ purchaseAttachedTo }
				renewableSitePurchases={ renewableSitePurchases ?? [] }
			/>
		);
	}

	if ( shouldShowExpiredRenewNotice( purchase, purchaseAttachedTo ) ) {
		return (
			<ExpiredRenewNotice
				purchase={ purchase }
				purchaseAttachedTo={ purchaseAttachedTo }
				refunded={ refunded }
			/>
		);
	}

	if ( purchase.partner_type ) {
		return null;
	}

	if ( shouldShowExpiringNotice( purchase, purchaseAttachedTo ) ) {
		return (
			<>
				{ cancellationOfferNotice && cancellationOfferNotice }
				<PurchaseExpiringNotice
					purchase={ purchase }
					purchaseAttachedTo={ purchaseAttachedTo }
					isDomainWithoutSite={ isDomainWithoutSite }
				/>
			</>
		);
	}

	if ( shouldShowCardExpiringNotice( purchase ) ) {
		return (
			<>
				{ cancellationOfferNotice && cancellationOfferNotice }
				<CreditCardExpiringNotice purchase={ purchase } />
			</>
		);
	}

	return cancellationOfferNotice;
}

function shouldShowExpiredRenewNotice(
	purchase: Purchase,
	purchaseAttachedTo: Purchase | undefined
): boolean {
	const usePlanInsteadOfIncludedPurchase = Boolean(
		isIncludedWithPlan( purchase ) && purchaseAttachedTo?.is_plan
	);
	const currentPurchase: Purchase =
		usePlanInsteadOfIncludedPurchase && purchaseAttachedTo ? purchaseAttachedTo : purchase;

	if ( ! isExpiredOrRemoved( currentPurchase ) ) {
		return false;
	}

	if ( isAkismetFreeProduct( currentPurchase ) ) {
		return false;
	}

	// PlanExpiryNotice owns this scenario for the plans it covers. When it
	// stays quiet for one of them that is a decision, not a gap, so we must
	// not fall back on this weaker message.
	if ( isEligibleForPlanExpiryNotice( currentPurchase ) ) {
		return false;
	}

	if ( purchase.is_renewable ) {
		return true;
	}

	if ( ! usePlanInsteadOfIncludedPurchase ) {
		return false;
	}

	if ( ! purchase.site_slug ) {
		return false;
	}

	return true;
}

function ExpiredRenewNotice( {
	purchase,
	purchaseAttachedTo,
	refunded,
}: {
	purchase: Purchase;
	purchaseAttachedTo: Purchase | undefined;
	refunded?: boolean;
} ) {
	const hasEnTranslation = useHasEnTranslation();

	// For purchases included with a plan (for example, a domain mapping
	// bundled with the plan), the plan purchase is used on this page when
	// there are other upcoming renewals to display, so for consistency it
	// should also be used here (where there are no upcoming renewals to
	// display).
	const usePlanInsteadOfIncludedPurchase = Boolean(
		isIncludedWithPlan( purchase ) && purchaseAttachedTo?.is_plan
	);
	const currentPurchase: Purchase =
		usePlanInsteadOfIncludedPurchase && purchaseAttachedTo ? purchaseAttachedTo : purchase;
	const includedPurchase = purchase;

	if ( purchase.is_renewable ) {
		const noticeText = ( () => {
			if ( refunded && isRemoved( currentPurchase ) ) {
				return __( 'Your refund has been processed and your purchase removed.' );
			}
			if ( isRemoved( currentPurchase ) ) {
				return __( 'This purchase has expired and is no longer in use.' );
			}
			return hasEnTranslation(
				'This purchase has expired and will be removed soon unless it is renewed.'
			)
				? __( 'This purchase has expired and will be removed soon unless it is renewed.' )
				: __( 'This purchase has expired and is no longer in use.' );
		} )();

		return (
			<Notice
				variant={ refunded && isRemoved( currentPurchase ) ? 'success' : 'error' }
				actions={
					shouldShowRenewNoticeAction( purchase ) ? (
						<RenewNoticeAction
							purchase={ purchase }
							onClick={ () => {
								window.location.href = getRenewalUrlFromPurchase( purchase );
							} }
						/>
					) : undefined
				}
			>
				{ noticeText }
			</Notice>
		);
	}

	// We can't show the action here, because it would try to renew the
	// included purchase (rather than the plan that it is attached to).
	// So we have to rely on the user going to the manage purchase page
	// for the plan to renew it there.
	const messageText =
		! isRemoved( currentPurchase ) &&
		hasEnTranslation(
			'Your <managePurchase>%(purchaseName)s plan</managePurchase> (which includes your %(includedPurchaseName)s subscription) has expired and will be removed soon unless it is renewed.'
		)
			? // translators: purchaseName is the name of the plan, includedPurchaseName is the name of the subscription included in the plan
				__(
					'Your <managePurchase>%(purchaseName)s plan</managePurchase> (which includes your %(includedPurchaseName)s subscription) has expired and will be removed soon unless it is renewed.'
				)
			: // translators: purchaseName is the name of the plan, includedPurchaseName is the name of the subscription included in the plan
				__(
					'Your <managePurchase>%(purchaseName)s plan</managePurchase> (which includes your %(includedPurchaseName)s subscription) has expired and is no longer in use.'
				);

	return (
		<Notice variant="error">
			{ createInterpolateElement(
				sprintf( messageText, {
					purchaseName: currentPurchase.is_domain
						? ( currentPurchase.meta ?? '' )
						: currentPurchase.product_name,
					includedPurchaseName: includedPurchase.is_domain
						? ( includedPurchase.meta ?? '' )
						: includedPurchase.product_name,
				} ),
				{
					managePurchase: (
						<RouterLink
							to={ billingPurchaseRoute.fullPath }
							params={ { purchaseId: purchase.ID } }
						/>
					),
				}
			) }
		</Notice>
	);
}

function ConciergeConsumedNotice() {
	return <Notice variant="info">{ __( 'This session has been used.' ) }</Notice>;
}

function NonProductOwnerNotice() {
	return (
		<Notice variant="info">
			{ __(
				'This product was purchased by a different WordPress.com account. To manage this product, log in to that account or contact the account owner.'
			) }
		</Notice>
	);
}

function AsyncPendingNotice() {
	return (
		<Notice variant="warning">
			{ __(
				'There is currently a payment processing for this subscription. Please wait for the payment to complete before attempting to make any changes.'
			) }
		</Notice>
	);
}

function InAppPurchaseNotice( { purchase }: { purchase: Purchase } ) {
	return (
		<Notice variant="info">
			{ createInterpolateElement(
				__(
					'This product is an in-app purchase. You can manage it from within <managePurchase/>the app store</managePurchase>.'
				),
				{
					managePurchase: <Link href={ purchase.iap_purchase_management_link ?? undefined } />,
				}
			) }
		</Notice>
	);
}

function TrialNotice( { purchase }: { purchase: Purchase } ) {
	const { recordTracksEvent } = useAnalytics();
	const onClickUpgrade = () => {
		if (
			purchase.product_slug === WooHostedPlans.WOO_HOSTED_FREE_TRIAL_PLAN_MONTHLY ||
			purchase.product_slug === DotcomPlans.ECOMMERCE_TRIAL_MONTHLY
		) {
			recordTracksEvent( 'calypso_subscription_trial_notice_cta_clicked', {
				current_plan_slug: purchase.product_slug,
				to_checkout: false,
			} );

			window.location.href =
				getSitePurchaseUpgradeUrl( purchase, getUpgradedPurchaseRedirectUrl( purchase ) ) ?? '';
			return;
		}

		recordTracksEvent( 'calypso_subscription_trial_notice_cta_clicked', {
			current_plan_slug: purchase.product_slug,
			to_checkout: true,
			upgrade_plan_slug: 'business',
		} );

		const siteSlug = purchase.site_slug ?? purchase.blog_id;
		window.location.href = wpcomLink(
			`/checkout/${ siteSlug }/business?redirectTo=/plans/my-plan/trial-upgraded/${ siteSlug }`
		);
		return;
	};

	const daysToExpiry = isExpiredOrRemoved( purchase )
		? 0
		: differenceInCalendarDays( new Date( purchase.expiry_date ), new Date() );
	const productType =
		purchase.product_slug === DotcomPlans.ECOMMERCE_TRIAL_MONTHLY ||
		purchase.product_slug === WooHostedPlans.WOO_HOSTED_FREE_TRIAL_PLAN_MONTHLY
			? __( 'Commerce' )
			: // translators: Business is a plan name
				__( 'Business' );
	const noticeText = daysToExpiry
		? sprintf(
				// translators: %expiry is the number of days remaining on the trial, %productType is the type of product (e.g. ecommerce)
				_n(
					'You have %(expiry)s day remaining on your free trial. Upgrade your plan to keep your %(productType)s features.',
					'You have %(expiry)s days remaining on your free trial. Upgrade your plan to keep your %(productType)s features.',
					daysToExpiry
				),
				{
					expiry: String( daysToExpiry ),
					productType: productType as string,
				}
			)
		: sprintf(
				// translators: %productType is the type of product (e.g. ecommerce)
				__(
					'Your free trial has expired. Upgrade your plan to keep your %(productType)s features.'
				),
				{
					productType,
				}
			);

	return (
		<Notice
			variant={
				isCloseToExpiration( purchase ) && ! isRecentMonthlyPurchase( purchase ) ? 'error' : 'info'
			}
			actions={
				<NoticeActionButton variant="solid" onClick={ onClickUpgrade }>
					{ __( 'Upgrade now' ) }
				</NoticeActionButton>
			}
		>
			{ noticeText }
		</Notice>
	);
}

function shouldShowCardExpiringNotice( purchase: Purchase ): boolean {
	if (
		isExpiredOrRemoved( purchase ) ||
		isOneTimePurchase( purchase ) ||
		isIncludedWithPlan( purchase ) ||
		! purchase.site_slug ||
		! purchase.payment_card_id ||
		purchase.is_hundred_year_domain
	) {
		return false;
	}

	if ( creditCardExpiresBeforeSubscription( purchase ) ) {
		return true;
	}
	return false;
}

export function shouldShowCardExpiringWarning( purchase: Purchase ): boolean {
	return Boolean(
		! isIncludedWithPlan( purchase ) &&
		purchase.payment_card_id &&
		creditCardExpiresBeforeSubscription( purchase ) &&
		isCloseToExpiration( purchase )
	);
}

function CreditCardExpiringNotice( { purchase }: { purchase: Purchase } ) {
	const cardDetails = {
		cardType: purchase.payment_card_type ?? '',
		cardNumber: Number( purchase.payment_details ) || 0,
		cardExpiry: purchase.payment_expiry ?? '',
	};

	const linkComponent = {
		link: (
			<RouterLink
				to={ billingPurchasePaymentMethodChangeRoute.fullPath }
				params={ { purchaseId: purchase.ID } }
			/>
		),
	};

	const translatedMessage = creditCardHasAlreadyExpired( purchase )
		? sprintf(
				// translators: cardType is a credit card brand, cardNumber is the last 4 digits of the credit card number, and cardExpiry is the card expiration date.
				__(
					'Your %(cardType)s ending in %(cardNumber)d expired %(cardExpiry)s – before the next renewal. Please <link>update your payment information</link>.'
				),
				cardDetails
			)
		: sprintf(
				// translators: cardType is a credit card brand, cardNumber is the last 4 digits of the credit card number, and cardExpiry is the card expiration date.
				__(
					'Your %(cardType)s ending in %(cardNumber)d expires %(cardExpiry)s – before the next renewal. Please <link>update your payment information</link>.'
				),
				cardDetails
			);

	return (
		<Notice variant={ shouldShowCardExpiringWarning( purchase ) ? 'error' : 'info' }>
			{ createInterpolateElement( translatedMessage, linkComponent ) }
		</Notice>
	);
}
