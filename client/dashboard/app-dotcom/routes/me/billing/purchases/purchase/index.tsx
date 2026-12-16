import { DomainProductSlugs } from '@automattic/api-core';
import {
	domainQuery,
	purchaseCancelFeaturesQuery,
	purchaseQuery,
	siteBySlugQuery,
	siteUsersWpcomQuery,
} from '@automattic/api-queries';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { calendar, commentAuthorAvatar, layout, info } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useAuth } from '../../../../../../app/auth';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { useAppContext } from '../../../../../../app/context';
import { ManageSubscriptionCard } from '../../../../../../billing/auto-renew/components/manage-subscription-card';
import GiftPurchaseSettings, {
	ReceivedGiftBadge,
	ReceivedGiftPurchasedByCard,
} from '../../../../../../billing/components/gift-purchase';
import AkismetApiKeyCard from '../../../../../../billing/license-keys/components/akismet-api-key-card';
import JetpackLicenseKeyCard from '../../../../../../billing/license-keys/components/jetpack-license-key-card';
import { PluginList } from '../../../../../../billing/license-keys/components/plugin-list';
import { DomainRegistrationAgreement } from '../../../../../../billing/purchase/components/domain-registration-agreement';
import { DomainTransferInfo } from '../../../../../../billing/purchase/components/domain-transfer-info';
import { ProductLink } from '../../../../../../billing/purchase/components/product-link';
import { PurchasePriceCard } from '../../../../../../billing/purchase/components/purchase-price-card';
import { PurchaseSecondSubtitle } from '../../../../../../billing/purchase/components/purchase-second-subtitle';
import { PurchaseSubtitle } from '../../../../../../billing/purchase/components/purchase-subtitle';
import { PurchaseHeaderActions } from '../../../../../../billing/purchase-actions/components/purchase-header-actions';
import { PurchaseSettingsActions } from '../../../../../../billing/purchase-actions/components/purchase-settings-actions';
import { usePurchaseHeaderActions } from '../../../../../../billing/purchase-actions/hooks/use-purchase-header-actions';
import { PurchaseNotice } from '../../../../../../billing/purchase-status/components/purchase-notice';
import { useFormattedTime } from '../../../../../../components/formatted-time';
import Grid from '../../../../../../components/grid';
import { MetadataList } from '../../../../../../components/metadata-list';
import OverviewCard from '../../../../../../components/overview-card';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import {
	getPlanExpiryUrgency,
	hasPlanExpiryNotice,
} from '../../../../../../components/plan-expiry-notice';
import RouterLink from '../../../../../../components/router-link';
import SiteIcon from '../../../../../../components/site-icon';
import {
	EmailPlanMailboxCard,
	isEmailPlanManagementEnabled,
} from '../../../../../../emails/plans/components/email-plan';
import { WPComResourceMeters } from '../../../../../../sites/plan/components/wpcom-resource-meters';
import {
	getTitleForDisplay,
	isExpiring,
	isRenewingBeforeExpiration,
	isIncludedWithPlan,
	isOneTimePurchase,
	isAkismetProduct,
	isAkismetFreeProduct,
	isExpiredAndInGracePeriod,
	isExpiredWithNoAutoRenewAttemptsLeft,
	isRemoved,
	isGiftedPlanPurchase,
	isReceivedGiftPurchase,
	isExpiredOrRemoved,
	mightStillAutoRenew,
	isCentennialPurchase,
} from '../../../../../../utils/purchase';
import { billingPurchaseRoute } from './route';
import type { Purchase } from '@automattic/api-core';

import './style.scss';

const SPACING = {
	DEFAULT: 'xl',
	SMALL: 'lg',
} as const;

export default function BillingPurchaseScreen() {
	const { purchaseId } = billingPurchaseRoute.useParams();
	const { data: purchase } = useSuspenseQuery( purchaseQuery( parseInt( purchaseId ) ) );

	if ( isGiftedPlanPurchase( purchase ) ) {
		return <GiftPurchaseSettings purchase={ purchase } />;
	}

	return <PurchaseSettingsContent purchase={ purchase } />;
}

function PurchaseSettingsContent( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const hasEnTranslation = useHasEnTranslation();
	const { supports } = useAppContext();
	const { data: site } = useQuery( {
		...siteBySlugQuery( purchase.site_slug ?? '' ),
		enabled: Boolean( purchase.site_slug ) && ! purchase.is_attached_to_holding_site,
	} );
	const { data: domain } = useQuery( {
		...domainQuery( purchase.meta ?? '' ),
		enabled: Boolean( purchase.meta ) && purchase.is_domain,
	} );
	const isIncluded = isIncludedWithPlan( purchase ) && Boolean( purchase.attached_to_purchase_id );
	const { data: parentPurchase } = useQuery( {
		...purchaseQuery( purchase.attached_to_purchase_id ?? 0 ),
		enabled: isIncluded,
	} );
	const formattedExpiry = useFormattedTime( purchase.expiry_date ?? '' );
	const formattedRenewal = useFormattedTime( purchase.renew_date ?? '' );
	const formattedParentExpiry = useFormattedTime( parentPurchase?.expiry_date ?? '' );
	const formattedParentRenewal = useFormattedTime( parentPurchase?.renew_date ?? '' );
	// During the expiration grace period, we don't want to display the
	// purchase.renew_date from the server even if there is an upcoming
	// auto-renewal attempt (since we want to communicate the urgency of the
	// renewal).
	const displayRenewDate = Boolean(
		! isExpiredOrRemoved( purchase ) && purchase.renew_date && ! isExpiring( purchase )
	);
	const parentWillRenew = parentPurchase
		? Boolean(
				parentPurchase.is_auto_renew_enabled &&
				parentPurchase.renew_date &&
				! isExpiring( parentPurchase )
			)
		: undefined;
	const expiryDateTitle = ( () => {
		if ( isIncluded && parentPurchase ) {
			return parentWillRenew ? __( 'Renews' ) : __( 'Expires' );
		}
		if ( isExpiredOrRemoved( purchase ) ) {
			return __( 'Expired' );
		}
		if ( isCentennialPurchase( purchase ) ) {
			return __( 'Paid until' );
		}
		if ( displayRenewDate ) {
			return purchase.is_delayed_downgrade_pending && hasEnTranslation( 'Downgrades and renews' )
				? __( 'Downgrades and renews' )
				: __( 'Renews' );
		}
		if ( isOneTimePurchase( purchase ) ) {
			return __( 'Renewal status' );
		}
		return __( 'Expires' );
	} )();

	const isCentennial = isCentennialPurchase( purchase );
	const { data: cancelFeaturesResponse } = useQuery( {
		...purchaseCancelFeaturesQuery( purchase.ID ),
	} );
	const features = cancelFeaturesResponse?.features ?? null;
	const hasExpiryInfo = ! purchase.is_partner_managed;
	// These two are deliberately separate: the header stands down whenever there
	// is a notice at all, while the expiry card only takes a color when there is
	// something the customer has to act on. While a renewal is still expected the
	// card reads "Auto-renew is enabled", or "Pending renewal" once past the
	// expiry date; coloring either would contradict what they say.
	const expiryUrgency = mightStillAutoRenew( purchase ) ? null : getPlanExpiryUrgency( purchase );
	const planExpiryNoticeShowing = hasPlanExpiryNotice( purchase );

	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const columns = isSmallViewport ? 1 : 2;
	const spacing = isSmallViewport ? SPACING.SMALL : SPACING.DEFAULT;
	const hasHeaderActions = usePurchaseHeaderActions( purchase ).length > 0;
	const shouldShowHeaderActions = Boolean(
		site?.options?.admin_url && ! isCentennial && hasHeaderActions
	);

	// Email plans order the overview cards as Renews, Renewal price, Mailbox, Site;
	// every other purchase keeps Site, Owner, Renews, Price. Extract the two cards
	// that move so they can be rendered before or after the price card.
	const isEmailPlan = isEmailPlanManagementEnabled( purchase );
	const siteCard =
		site &&
		( site.options?.is_domain_only &&
		purchase.is_domain &&
		purchase.product_slug !== DomainProductSlugs.TRANSFER_IN &&
		domain?.can_transfer_to_other_site ? (
			<OverviewCard
				icon={ <Icon icon={ layout } /> }
				title={ __( 'Attach to a site' ) }
				heading={ __( 'No site attached' ) }
				description={ __( 'Attach this domain name to a new or existing site.' ) }
				link={ `/domains/${ purchase.meta }/transfer/other-site` }
				intent="upsell"
			/>
		) : (
			<OverviewCard
				icon={ <SiteIcon site={ site } /> }
				title={ __( 'Site' ) }
				heading={ site.name }
				description={ purchase.site_slug }
				link={ supports.sites ? `/sites/${ purchase.site_slug }` : undefined }
			/>
		) );
	const isOwner = String( user.ID ) === String( purchase.user_id );
	const canSeeSiteUsers = Boolean( site?.capabilities?.manage_options );
	const { data: siteUsers } = useQuery( {
		...siteUsersWpcomQuery( site?.ID ?? 0 ),
		enabled: Boolean( site ) && ! isOwner && canSeeSiteUsers && ! isEmailPlan,
	} );
	const otherOwner = siteUsers?.find(
		( siteUser ) => String( siteUser.ID ) === String( purchase.user_id )
	);
	const ownerOrMailboxCard = isEmailPlan ? (
		<EmailPlanMailboxCard purchase={ purchase } />
	) : (
		<OverviewCard
			icon={ commentAuthorAvatar }
			title={ __( 'Owner' ) }
			heading={
				isOwner
					? user.display_name
					: otherOwner?.name || otherOwner?.login || __( 'Owned by a different user' )
			}
			description={ isOwner ? user.email : otherOwner?.email }
		/>
	);

	const title =
		purchase.is_domain && isCentennial && purchase.meta
			? purchase.meta
			: getTitleForDisplay( purchase );

	return (
		<PageLayout
			size="small"
			header={
				<Stack direction="column" gap="sm">
					<PageHeader
						prefix={ <Breadcrumbs length={ 3 } /> }
						title={
							isReceivedGiftPurchase( purchase ) ? (
								<Stack gap="sm" align="center" justify="flex-start" wrap="wrap" render={ <span /> }>
									<span>{ title }</span>
									<ReceivedGiftBadge purchase={ purchase } />
								</Stack>
							) : (
								title
							)
						}
						actions={
							shouldShowHeaderActions && (
								<PurchaseHeaderActions
									purchase={ purchase }
									planExpiryNoticeShowing={ planExpiryNoticeShowing }
								/>
							)
						}
						description={
							<MetadataList>
								<PurchaseSubtitle purchase={ purchase } />
								<ProductLink purchase={ purchase } />
								<DomainRegistrationAgreement purchase={ purchase } />
							</MetadataList>
						}
					/>

					<PurchaseSecondSubtitle purchase={ purchase } />

					{ purchase.product_slug === DomainProductSlugs.TRANSFER_IN && (
						<DomainTransferInfo purchase={ purchase } />
					) }
					{ ! purchase.partner_name && <PluginList purchase={ purchase } /> }
				</Stack>
			}
		>
			<Stack direction="column" gap="xl">
				<PurchaseNotice purchase={ purchase } />
				<Grid
					columns={ columns }
					gap={ spacing }
					className={ isEmailPlan ? 'purchase-settings__email-overview-cards' : undefined }
				>
					{ ! isEmailPlan && siteCard }
					{ ! isEmailPlan && ownerOrMailboxCard }
					{ hasExpiryInfo &&
						( isRemoved( purchase ) ? (
							<OverviewCard icon={ info } title={ __( 'Status' ) } heading={ __( 'Removed' ) } />
						) : (
							<OverviewCard
								icon={ calendar }
								title={ expiryDateTitle }
								intent={ expiryUrgency === 'info' ? undefined : ( expiryUrgency ?? undefined ) }
								heading={ ( () => {
									if ( isIncluded && parentPurchase ) {
										return parentWillRenew ? formattedParentRenewal : formattedParentExpiry;
									}
									// Past-expiry purchases show their expiry date, keeping the heading
									// consistent with the "Expired" title above.
									if ( isExpiredAndInGracePeriod( purchase ) ) {
										return formattedExpiry;
									}
									if ( isOneTimePurchase( purchase ) ) {
										return __( 'One-time purchase' );
									}
									if ( isAkismetFreeProduct( purchase ) ) {
										return __( 'Never expires' );
									}
									if ( displayRenewDate ) {
										return formattedRenewal;
									}
									if ( isRemoved( purchase ) ) {
										return __( 'Inactive' );
									}
									return formattedExpiry;
								} )() }
								description={ ( () => {
									if ( isCentennial ) {
										return undefined;
									}
									if ( purchase.is_auto_renew_enabled && isExpiredAndInGracePeriod( purchase ) ) {
										// Only "pending" while an auto-renew attempt may still be coming;
										// past the last attempt, nothing is pending (and the toggle is hidden).
										return mightStillAutoRenew( purchase ) ? __( 'Pending renewal' ) : undefined;
									}
									if ( purchase.is_auto_renew_enabled && isRenewingBeforeExpiration( purchase ) ) {
										return __( 'Auto-renew is enabled' );
									}
									if ( isIncluded && purchase.attached_to_purchase_id ) {
										return (
											<RouterLink
												to={ billingPurchaseRoute.fullPath }
												params={ { purchaseId: purchase.attached_to_purchase_id } }
											>
												{ parentPurchase && ! parentWillRenew
													? __( 'Expires with plan' )
													: __( 'Renews with plan' ) }
											</RouterLink>
										);
									}
									if ( purchase.is_trial_plan || isAkismetFreeProduct( purchase ) ) {
										return undefined;
									}
									if ( isExpiredWithNoAutoRenewAttemptsLeft( purchase ) ) {
										return undefined;
									}
									if ( purchase.is_auto_renew_enabled ) {
										return __( 'Will not auto-renew because there is no payment method' );
									}
									if ( isOneTimePurchase( purchase ) ) {
										return __( 'Does not renew' );
									}
									return __( 'Auto-renew is disabled' );
								} )() }
							/>
						) ) }
					<PurchasePriceCard purchase={ purchase } />
					<ReceivedGiftPurchasedByCard purchase={ purchase } />
					{ isEmailPlan && ownerOrMailboxCard }
					{ isEmailPlan && siteCard }
					{ purchase.is_jetpack_plan_or_product && (
						<JetpackLicenseKeyCard purchaseId={ purchase.ID } />
					) }
					{ isAkismetProduct( purchase ) && purchase.is_attached_to_holding_site && (
						<AkismetApiKeyCard />
					) }
				</Grid>
				{ ! purchase.is_trial_plan && ! isCentennial && ! isRemoved( purchase ) && (
					<ManageSubscriptionCard purchase={ purchase } />
				) }
				{ ( ( site && ! isRemoved( purchase ) ) || ( features && features.length > 0 ) ) && (
					<WPComResourceMeters purchase={ purchase } site={ site } features={ features } />
				) }
				<PurchaseSettingsActions purchase={ purchase } />
			</Stack>
		</PageLayout>
	);
}
