import {
	DomainProductSlugs,
	useMyDomainInputMode,
	WPCOM_DIFM_LITE,
	OFFSITE_REDIRECT,
	DomainTransferStatus,
} from '@automattic/api-core';
import {
	domainQuery,
	purchaseCancelFeaturesQuery,
	purchaseQuery,
	userPurchaseSetAutoRenewQuery,
	siteDifmWebsiteContentQuery,
	siteJetpackKeysQuery,
	reinstallMarketplacePluginsQuery,
	siteBySlugQuery,
	siteUsersWpcomQuery,
	productsQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { domainManagementEdit, domainUseMyDomain } from '@automattic/domains-table/src/utils/paths';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { formatCurrency } from '@automattic/number-formatters';
import { INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS } from '@automattic/urls';
import { useQuery, useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
	__experimentalText as Text,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	Button,
	ToggleControl,
	Notice,
	Icon,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, _x, sprintf } from '@wordpress/i18n';
import {
	moreVertical,
	calendar,
	currencyDollar,
	commentAuthorAvatar,
	layout,
	info,
	check,
} from '@wordpress/icons';
import { Link } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../../../app/analytics';
import { useAuth } from '../../../../../../app/auth';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { useAppContext } from '../../../../../../app/context';
import { useLocale } from '../../../../../../app/locale';
import { domainRoute } from '../../../../../../app/router/domains';
import { emailsRoute } from '../../../../../../app/router/emails';
import {
	cancelPurchaseRoute,
	changePaymentMethodRoute,
	purchaseSettingsRoute,
} from '../../../../../../app/router/me';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import GiftPurchaseSettings, {
	ReceivedGiftBadge,
} from '../../../../../../billing/components/gift-purchase';
import { useIsSplitCancelRemoveEnabled } from '../../../../../../billing/hooks/use-is-split-cancel-remove-enabled';
import AkismetApiKeyCard from '../../../../../../billing/license-keys/components/akismet-api-key-card';
import JetpackLicenseKeyCard from '../../../../../../billing/license-keys/components/jetpack-license-key-card';
import { MovePurchaseActionItem } from '../../../../../../billing/move-purchase/components/move-purchase-action-item';
import { PurchasePaymentMethod } from '../../../../../../billing/payment-methods/components/purchase-payment-method';
import { classifyPurchaseForCopy } from '../../../../../../billing/purchase-cancellation/utils/classify-purchase-for-copy';
import {
	getCancelButtonCopy,
	getRemoveButtonCopy,
} from '../../../../../../billing/purchase-cancellation/utils/get-cancel-remove-copy';
import { PurchaseNotice } from '../../../../../../billing/purchase-status/components/purchase-notice';
import { getDisableAutoRenewWarning } from '../../../../../../billing/purchase-status/utils/get-disable-auto-renew-warning';
import { getPlanChangeAction } from '../../../../../../billing/purchase-status/utils/get-plan-change-action';
import { ActionList } from '../../../../../../components/action-list';
import { Card, CardBody } from '../../../../../../components/card';
import ClipboardInputControl from '../../../../../../components/clipboard-input-control';
import ConfirmModal from '../../../../../../components/confirm-modal';
import { useFormattedTime } from '../../../../../../components/formatted-time';
import Grid from '../../../../../../components/grid';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import { MetadataList, MetadataItem } from '../../../../../../components/metadata-list';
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
	AddMailboxesActionItem,
	EmailPlanMailboxCard,
	EmailPlanPriceCard,
	ManageEmailPlanActionItem,
	isEmailPlanAtHighestTier,
	isEmailPlanManagementEnabled,
} from '../../../../../../emails/email-plans/components/email-plan';
import SiteBandwidthStat from '../../../../../../sites/plan/components/plan-card/site-bandwidth-stat';
import SiteStorageStat from '../../../../../../sites/storage/components/site-storage-stat';
import { formatDate } from '../../../../../../utils/datetime';
import { isJetpackCloud } from '../../../../../../utils/jetpack';
import { wpcomLink } from '../../../../../../utils/link';
import {
	getBillPeriodLabel,
	getTitleForDisplay,
	getSubtitleForDisplay,
	isExpiring,
	isRenewingBeforeExpiration,
	isIncludedWithPlan,
	isOneTimePurchase,
	isMarketplaceHoldingSitePurchase,
	isMarketplacePlugin,
	isAkismetProduct,
	isJetpackCrmProduct,
	isTitanMail,
	isGoogleWorkspace,
	isDomainTransfer,
	isDomainMapping,
	isDotcomPlan,
	getRenewalUrlFromPurchase,
	isStorageUpgradeEligible,
	isAkismetFreeProduct,
	isExpiredAndInGracePeriod,
	isExpiredWithNoAutoRenewAttemptsLeft,
	isRemoved,
	isManageableByUser,
	isGiftedPlanPurchase,
	isReceivedGiftPurchase,
	isReceivedGiftStillPrepaid,
	isExpiredOrRemoved,
	mightStillAutoRenew,
	isWithinRefundWindowDowngradeEligible,
	isCentennialPurchase,
	hasAmountAvailableToRefund,
	getDelayedDowngradeRenewalPriceText,
} from '../../../../../../utils/purchase';
import {
	getPlanChangeReturnUrls,
	getSitePurchaseUpgradeUrl,
	getSitePurchaseStorageUpgradeUrl,
	getUpgradedPurchaseRedirectUrl,
} from '../../../../../../utils/site-url';
import type { User, Purchase, Site, CancellationFeature } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

import './style.scss';

const SPACING = {
	DEFAULT: 'xl',
	SMALL: 'lg',
} as const;

function renewPurchase( purchase: Purchase ): void {
	window.location.href = getRenewalUrlFromPurchase( purchase );
}

/**
 * Whether a product is on sale, `undefined` until known. Fetched only for Jetpack purchases.
 */
function useIsOnSale( purchase: Purchase ): ( ( productSlug: string ) => boolean ) | undefined {
	const { data, isError, isFetching } = useQuery( {
		...productsQuery(),
		enabled: purchase.is_jetpack_plan_or_product,
	} );
	// Stale data, kept while refreshing or after a failed refresh, may predate the launch.
	if ( ! data || isError || isFetching ) {
		return undefined;
	}
	return ( productSlug ) => data[ productSlug ]?.available === true;
}

/** Where to send anything that isn't a WordPress.com plan to upgrade. */
function getNonPlanUpgradeAction(
	purchase: Purchase,
	isOnSale?: ( productSlug: string ) => boolean
): { href: string; title: string } | undefined {
	if ( ! purchase.is_upgradable ) {
		return undefined;
	}
	// Titan email upgrades route through the flag-gated tier grid; without the flag
	// the upgrade URL would fall through to the wrong (site plan) page.
	if ( isTitanMail( purchase ) && ! config.isEnabled( 'emails/titan-tiers' ) ) {
		return undefined;
	}
	// The highest email tier has nothing to upgrade to; "Manage your plan"
	// takes over so the user can still reach the plan grid.
	if ( isEmailPlanAtHighestTier( purchase ) ) {
		return undefined;
	}
	const href = getSitePurchaseUpgradeUrl(
		purchase,
		getUpgradedPurchaseRedirectUrl( purchase ),
		isOnSale
	);
	return href
		? {
				href,
				// Jetpack plans are plans too, even though they route through here
				// rather than the WordPress.com plan-change helper.
				title: purchase.is_plan ? __( 'Upgrade plan' ) : __( 'Upgrade subscription' ),
			}
		: undefined;
}

/**
 * Whether the storage upgrade action is offered.
 *
 * Partner-managed subscriptions are excluded for the same reason `is_upgradable`
 * is false for them server-side: the partner does the buying. There is no
 * server-side flag for the storage add-on specifically, so it is checked here.
 */
function isStorageUpgradeShown( purchase: Purchase ): boolean {
	return (
		isStorageUpgradeEligible( purchase ) &&
		! isExpiredOrRemoved( purchase ) &&
		! purchase.is_partner_managed
	);
}

/**
 * The label for the control that starts an upgrade — the body button, the header
 * CTA and the quick-actions menu item.
 *
 * Usually just "Upgrade", since the surrounding title already says what is being
 * upgraded. The exception is when the storage upgrade action is alongside it, in
 * which case the label has to name what it upgrades so the two can be told apart.
 */
function getUpgradeControlLabel(
	purchase: Purchase,
	distinguishingLabel: string,
	hasEnTranslation: ( single: string, context?: string ) => boolean
): string {
	if ( isStorageUpgradeShown( purchase ) ) {
		return distinguishingLabel;
	}
	// "Upgrade" under this context is new to this codebase, so it is not
	// translated here yet. Until it syncs, fall back to the longer label, which
	// is translated everywhere.
	return hasEnTranslation( 'Upgrade', 'Call to action to buy a new plan' )
		? _x( 'Upgrade', 'Call to action to buy a new plan' )
		: distinguishingLabel;
}

/**
 * Label and destination for the header CTA and quick-actions menu, which promote
 * upgrades only — offering downgrades is the body action's job.
 */
function getHeaderUpgradeAction(
	purchase: Purchase,
	isOnSale?: ( productSlug: string ) => boolean
): { href: string; title: string } | undefined {
	// WordPress.com plans go through the shared helper. A plan that gets nothing
	// back has no upgrade to offer, and the non-plan path rejects it too.
	const planAction = getPlanChangeAction( purchase, {
		...getPlanChangeReturnUrls( purchase ),
		upgradeOnly: true,
	} );
	if ( planAction ) {
		return { href: planAction.href, title: planAction.title };
	}

	return getNonPlanUpgradeAction( purchase, isOnSale );
}

function isAutoRenewToggleDisabled( purchase: Purchase, user: User ): boolean {
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return true;
	}

	return purchase.is_auto_renew_enabled
		? ! purchase.can_disable_auto_renew
		: ! purchase.can_reenable_auto_renewal;
}

function upgradePurchase( upgradeUrl: string ): void {
	window.location.href = upgradeUrl;
}

function ProductLink( { purchase }: { purchase: Purchase } ) {
	// Jetpack Cloud has no domain or email management of its own.
	if ( isJetpackCloud() ) {
		return null;
	}

	if (
		( purchase.is_domain || purchase.product_slug === OFFSITE_REDIRECT ) &&
		purchase.site_slug &&
		purchase.meta
	) {
		const text = __( 'Domain settings' );
		return (
			<MetadataItem>
				<RouterLink to={ domainRoute.to } params={ { domainName: purchase.meta } }>
					{ text }
				</RouterLink>
			</MetadataItem>
		);
	}

	if ( isGoogleWorkspace( purchase ) || isTitanMail( purchase ) ) {
		const text = __( 'Email settings' );
		return (
			<MetadataItem>
				<RouterLink to={ emailsRoute.to }>{ text }</RouterLink>
			</MetadataItem>
		);
	}

	return null;
}

interface PurchaseHeaderAction {
	label: string;
	href: string;
	recordClick: () => void;
}

/**
 * The quick actions offered in the page header, most prominent first. Empty for
 * anyone but the purchase's owner.
 */
function usePurchaseHeaderActions( purchase: Purchase ): PurchaseHeaderAction[] {
	const hasEnTranslation = useHasEnTranslation();
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();
	const isOnSale = useIsOnSale( purchase );

	// The purchase list gates its renewal link on ownership too.
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return [];
	}

	const actions: PurchaseHeaderAction[] = [];
	const upgradeAction = getHeaderUpgradeAction( purchase, isOnSale );
	const storageUpgradeUrl = getSitePurchaseStorageUpgradeUrl( purchase );

	if ( upgradeAction ) {
		actions.push( {
			label: getUpgradeControlLabel( purchase, upgradeAction.title, hasEnTranslation ),
			href: upgradeAction.href,
			recordClick: () =>
				recordTracksEvent( 'calypso_purchases_upgrade_plan', {
					status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
					plan: purchase.product_name,
				} ),
		} );
	}

	if ( isStorageUpgradeShown( purchase ) && storageUpgradeUrl ) {
		actions.push( {
			label: _x( 'Upgrade storage', 'Buy more storage space for the subscription.' ),
			href: storageUpgradeUrl,
			recordClick: () =>
				recordTracksEvent( 'calypso_purchases_upgrade_storage', {
					status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
					plan: purchase.product_name,
				} ),
		} );
	}

	if ( purchase.can_explicit_renew ) {
		actions.push( {
			label: _x(
				'Renew',
				'Immediately pay for and receive another term of the subscription, extending the expiration date by another term.'
			),
			href: getRenewalUrlFromPurchase( purchase ),
			recordClick: () =>
				recordTracksEvent( 'calypso_purchases_renew_now_click', {
					product_slug: purchase.product_slug,
					position: 'purchase-settings',
				} ),
		} );
	}

	return actions;
}

function PurchaseActionMenu( { actions }: { actions: PurchaseHeaderAction[] } ) {
	if ( actions.length === 0 ) {
		return null;
	}

	return (
		<DropdownMenu
			toggleProps={ { __next40pxDefaultSize: true } }
			icon={ moreVertical }
			label={ __( 'Quick actions' ) }
		>
			{ () => (
				<MenuGroup>
					{ actions.map( ( action ) => (
						<MenuItem
							key={ action.label }
							onClick={ () => {
								action.recordClick();
								window.location.href = action.href;
							} }
						>
							{ action.label }
						</MenuItem>
					) ) }
				</MenuGroup>
			) }
		</DropdownMenu>
	);
}

/**
 * The header's quick actions. The most prominent one is a button and the rest go
 * behind the overflow menu, so a purchase with a single action never hides it
 * in a menu of one.
 */
export function PurchaseHeaderActions( {
	purchase,
	planExpiryNoticeShowing,
}: {
	purchase: Purchase;
	planExpiryNoticeShowing: boolean;
} ) {
	const actions = usePurchaseHeaderActions( purchase );
	// While the plan-expiry notice is up it owns the call to action, so nothing is
	// promoted out of the menu to compete with it.
	const promotedAction = planExpiryNoticeShowing ? undefined : actions[ 0 ];
	// Email plans surface every action in the list below, so an overflow menu
	// would only duplicate them.
	const overflowActions = isEmailPlanManagementEnabled( purchase )
		? []
		: actions.filter( ( action ) => action !== promotedAction );

	return (
		<>
			{ promotedAction && (
				<Button
					__next40pxDefaultSize
					variant="primary"
					href={ promotedAction.href }
					onClick={ promotedAction.recordClick }
				>
					{ promotedAction.label }
				</Button>
			) }
			{ overflowActions.length > 0 && (
				<PageHeader.ActionMenu>
					<PurchaseActionMenu actions={ overflowActions } />
				</PageHeader.ActionMenu>
			) }
		</>
	);
}

export function CancelOrRemoveActionButton( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const navigate = useNavigate();
	const locale = useLocale();

	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}

	// A fully removed subscription (no longer active) has nothing left to
	// cancel or remove.
	if ( isRemoved( purchase ) ) {
		return null;
	}

	// The host owns the billing relationship for these, so cancelling has to
	// happen there. `is_cancelable` and `is_removable` are both false server-side
	// for them, but visibility below is driven by auto-renew state rather than by
	// those flags, so the check has to be repeated here. Agency-provisioned
	// purchases are bought through WordPress.com and stay cancellable.
	if ( purchase.is_host_managed ) {
		return null;
	}

	// Only support can cancel or remove some purchases.
	if ( ! isManageableByUser( purchase ) ) {
		return null;
	}

	// WordAds and non-primary domain warnings are shown inline on the confirmation screen
	// under purchases/split-cancel-remove (see cancellation-main-content.tsx).
	// FIXME: render "Domain transfers can take anywhere from five to seven days to complete." next to cancel button (see domainTransferDuration)

	const goToCancel = ( intent?: 'cancel' | 'remove' ) =>
		navigate( {
			to: cancelPurchaseRoute.fullPath,
			params: { purchaseId: purchase.ID },
			...( intent ? { search: { intent } } : {} ),
		} );

	const hasRefund = hasAmountAvailableToRefund( purchase );
	const autoRenewOn = purchase.is_auto_renew_enabled;
	// A purchase bundled with a plan renews with that plan, so cancelling its
	// auto-renew is meaningless — removal is the only action that does anything.
	// Only domain connections can be removed on their own; the rest of a plan's
	// bundle has to go with the plan.
	const isBundledWithPlan = isIncludedWithPlan( purchase );
	// Domain transfer gate: non-refundable transfers can't be cancelled without
	// support intervention (preserves legacy behavior on classic; adds it to
	// dashboard). Remove button is unaffected — a completed transfer with
	// auto-renew off can still be removed below.
	const isTransferNonRefundable = isDomainTransfer( purchase ) && ! hasRefund;
	// Visibility is driven mainly by what the user controls:
	// - Cancel: auto-renew is on (stopping it halts any upcoming retry too).
	// - Remove: auto-renew is already off (cancelled subscriptions awaiting
	//   removal, etc.).
	// During the post-expiration grace period, we force the "Remove"
	// option, though; given how close the subscription is to being removed
	// anyway, turning off auto-renew via a "cancel" option would be
	// confusing. (If the subscription still has grace period renewal
	// attempts scheduled, the user can still disable auto-renew via the
	// dedicated toggle instead.)
	// When a refund is available with auto-renew still on, the refund path is
	// surfaced inside the cancel flow via RefundEligibilityNotice instead of
	// a second CTA here.
	// Verified against wpcom-billing backend — cancel / disable-auto-renew /
	// delete endpoints all accept the call in pending-renewal state, so we
	// don't need to special-case it.
	const showCancel =
		! isBundledWithPlan &&
		autoRenewOn &&
		! isTransferNonRefundable &&
		! isExpiredAndInGracePeriod( purchase );
	const showRemove = isBundledWithPlan
		? isDomainMapping( purchase )
		: ! autoRenewOn || isExpiredAndInGracePeriod( purchase );

	if ( ! showCancel && ! showRemove ) {
		return null;
	}

	// Use non-breaking spaces in the date so it doesn't wrap mid-date
	// (e.g. "April\n16, 2027") in narrow viewports.
	const expiryDateFormatted = purchase.expiry_date
		? formatDate( new Date( purchase.expiry_date ), locale, {
				dateStyle: 'long',
			} ).replace( / /g, '\u00A0' )
		: '';

	const category = classifyPurchaseForCopy( purchase );
	const cancelCopy = showCancel
		? getCancelButtonCopy( {
				category,
				productName: purchase.product_name,
				expiryDateFormatted,
			} )
		: null;
	const removeCopy = showRemove
		? getRemoveButtonCopy( { category, productName: purchase.product_name, hasRefund } )
		: null;

	return (
		<>
			{ cancelCopy && (
				<ActionList.ActionItem
					title={ cancelCopy.label }
					description={ cancelCopy.description }
					actions={
						<Button
							variant="secondary"
							// When Remove is shown alongside Cancel, keep Cancel neutral so
							// the destructive emphasis goes to Remove only. When Cancel is
							// the lone destructive action, make it red.
							isDestructive={ ! showRemove }
							size="compact"
							onClick={ () => goToCancel( 'cancel' ) }
						>
							{ _x( 'Cancel', 'Stop the subscription from automatically charging and renewing' ) }
						</Button>
					}
				/>
			) }
			{ removeCopy && (
				<ActionList.ActionItem
					title={ removeCopy.label }
					description={ removeCopy.description }
					actions={
						<Button
							variant="secondary"
							isDestructive
							size="compact"
							onClick={ () => goToCancel( 'remove' ) }
						>
							{ _x(
								'Remove',
								'Remove the cancelled or expired subscription from the list of active purchases.'
							) }
						</Button>
					}
				/>
			) }
		</>
	);
}

export function StorageUpgradeActionButton( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}
	if ( ! isStorageUpgradeShown( purchase ) ) {
		return null;
	}
	const storageUpgradeUrl = getSitePurchaseStorageUpgradeUrl( purchase );
	if ( ! storageUpgradeUrl ) {
		return null;
	}
	return (
		<ActionList.ActionItem
			title={ __( 'Upgrade storage' ) }
			description={ __( 'Get more storage space.' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_upgrade_storage', {
							status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
							plan: purchase.product_name,
						} );
						upgradePurchase( storageUpgradeUrl );
					} }
				>
					{ _x( 'Upgrade storage', 'Buy more storage space for the subscription.' ) }
				</Button>
			}
		/>
	);
}

// Which downgrade flow the user is about to enter, for analytics.
function getDowngradeMode( purchase: Purchase ): string {
	if ( purchase.is_past_expiry_date && purchase.is_plan ) {
		return 'expired';
	}
	if ( isWithinRefundWindowDowngradeEligible( purchase ) ) {
		return 'refund-window';
	}
	return 'delayed-downgrade';
}

/**
 * The single entry point for moving a purchase onto something else.
 * WordPress.com plans can change in either direction; everything else can only
 * upgrade.
 */
export function ProductChangeActionItem( { purchase }: { purchase: Purchase } ) {
	const hasEnTranslation = useHasEnTranslation();
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();
	const isOnSale = useIsOnSale( purchase );

	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}

	const recordUpgradeClick = () =>
		recordTracksEvent( 'calypso_purchases_upgrade_plan', {
			status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
			plan: purchase.product_name,
		} );

	if ( isDotcomPlan( purchase ) ) {
		const action = getPlanChangeAction( purchase, getPlanChangeReturnUrls( purchase ) );
		if ( ! action ) {
			return null;
		}

		return (
			<ActionList.ActionItem
				title={ action.title }
				description={ action.description }
				actions={
					<Button
						variant="secondary"
						size="compact"
						onClick={ () => {
							if ( action.offersDowngrades ) {
								recordTracksEvent( 'calypso_purchases_change_plan_click', {
									product_slug: purchase.product_slug,
									mode: getDowngradeMode( purchase ),
								} );
							} else {
								recordUpgradeClick();
							}
							window.location.href = action.href;
						} }
					>
						{ action.offersDowngrades
							? __( 'View plans' )
							: getUpgradeControlLabel( purchase, action.title, hasEnTranslation ) }
					</Button>
				}
			/>
		);
	}

	const upgradeAction = getNonPlanUpgradeAction( purchase, isOnSale );
	if ( ! upgradeAction ) {
		return null;
	}

	return (
		<ActionList.ActionItem
			title={ upgradeAction.title }
			description={ __( 'Find the best fit for your needs.' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordUpgradeClick();
						upgradePurchase( upgradeAction.href );
					} }
				>
					{ getUpgradeControlLabel( purchase, upgradeAction.title, hasEnTranslation ) }
				</Button>
			}
		/>
	);
}

function RenewActionButton( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	// The purchase list gates its renewal link on these same two conditions.
	const canBeRenewed =
		purchase.can_explicit_renew && String( user.ID ) === String( purchase.user_id );
	const { recordTracksEvent } = useAnalytics();
	if ( ! canBeRenewed ) {
		return null;
	}

	return (
		<ActionList.ActionItem
			title={ __( 'Renew now' ) }
			description={ __( 'Renew your subscription manually.' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_renew_now_click', {
							product_slug: purchase.product_slug,
							position: 'purchase-settings',
						} );
						renewPurchase( purchase );
					} }
				>
					{ _x(
						'Renew',
						'Immediately pay for and receive another term of the subscription, extending the expiration date by another term.'
					) }
				</Button>
			}
		/>
	);
}

function JetpackCRMDownloadsButton( { purchase }: { purchase: Purchase } ) {
	const { recordTracksEvent } = useAnalytics();

	// Only show for Jetpack CRM Products
	if ( ! isJetpackCrmProduct( purchase.product_slug ) ) {
		return null;
	}

	// We'll pass the purchase ID in the URL, and the CRM Downloads component will fetch the actual license key
	const path = wpcomLink( `/purchases/crm-downloads/${ purchase.ID }` );

	return (
		<ActionList.ActionItem
			title={ __( 'CRM Downloads' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_crm_downloads_click', {
							product_slug: purchase.product_slug,
						} );
						window.location.href = path;
					} }
				>
					{ __( 'CRM Downloads' ) }
				</Button>
			}
		/>
	);
}

function ReinstallButton( { purchase }: { purchase: Purchase } ) {
	const { mutate: reinstallPlugins, isPending: isMutationPending } = useMutation(
		withSnackbar( reinstallMarketplacePluginsQuery( purchase.blog_id ), {
			success: __( 'Plugins reinstalled.' ),
			error: __( 'Failed to reinstall plugins.' ),
		} )
	);
	if ( ! isMarketplacePlugin( purchase ) ) {
		return null;
	}
	if ( isMarketplaceHoldingSitePurchase( purchase ) ) {
		return null;
	}

	return (
		<ActionList.ActionItem
			title={ __( 'Reinstall plugins' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					disabled={ isMutationPending }
					onClick={ () => {
						reinstallPlugins();
					} }
				>
					{ __( 'Reinstall plugins' ) }
				</Button>
			}
		/>
	);
}

function PurchaseSettingsActions( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const isOwner = String( user.ID ) === String( purchase.user_id );
	const hasProductAction =
		( isMarketplacePlugin( purchase ) && ! isMarketplaceHoldingSitePurchase( purchase ) ) ||
		isJetpackCrmProduct( purchase.product_slug );

	// 100-year plans and domains have no self-serve actions (no upgrade, no
	// renew, no cancel/remove). Skip the card entirely so we don't render an
	// empty shell.
	if ( isCentennialPurchase( purchase ) ) {
		return null;
	}

	// Same for host-managed plans: upgrade and renew are false server-side and
	// cancel/remove are gated above, so every action in the list resolves to
	// nothing. Product links like CRM downloads still work, so the card stays
	// when there is one of those to show.
	if ( purchase.is_host_managed && ! hasProductAction ) {
		return null;
	}

	// Users who don't own the purchase are only supposed to get a limited set
	// of management links; if they aren't available, skip the card entirely so
	// we don't render an empty shell.
	if ( ! isOwner && ! hasProductAction ) {
		return null;
	}

	// Skip the card for a purchase only support can change: cancel and remove are
	// hidden above, and prepaid credits have nothing to renew or upgrade.
	if ( ! isManageableByUser( purchase ) && ! hasProductAction ) {
		return null;
	}

	return (
		<VStack spacing={ 4 }>
			<ActionList>
				<ReinstallButton purchase={ purchase } />
				<JetpackCRMDownloadsButton purchase={ purchase } />
				<ProductChangeActionItem purchase={ purchase } />
				{ ! isExpiredOrRemoved( purchase ) && isEmailPlanAtHighestTier( purchase ) && (
					<ManageEmailPlanActionItem purchase={ purchase } />
				) }
				<StorageUpgradeActionButton purchase={ purchase } />
				{ ! isExpiredOrRemoved( purchase ) && isEmailPlanManagementEnabled( purchase ) && (
					<AddMailboxesActionItem purchase={ purchase } />
				) }
				<RenewActionButton purchase={ purchase } />
				<MovePurchaseActionItem purchase={ purchase } />
				<CancelOrRemoveActionButton purchase={ purchase } />
			</ActionList>
		</VStack>
	);
}

function PurchaseFeatureItems( { features }: { features: CancellationFeature[] } ) {
	return (
		<VStack spacing={ 4 }>
			<Text weight="bold">{ __( 'Included with your purchase' ) }</Text>
			<VStack as="ul" spacing={ 1 } className="purchase-settings__feature-list">
				{ features.map( ( feature ) => (
					<HStack key={ feature.feature_id } as="li" justify="flex-start" spacing={ 3 }>
						<Icon icon={ check } size={ 24 } className="purchase-settings__feature-icon" />
						<Text>{ feature.title }</Text>
					</HStack>
				) ) }
			</VStack>
		</VStack>
	);
}

function WPComResourceMeters( {
	purchase,
	site,
	features,
}: {
	purchase: Purchase;
	site?: Site;
	features: CancellationFeature[] | null;
} ) {
	const showStorage = isDotcomPlan( purchase ) && Boolean( site );
	const hasFeatures = features && features.length > 0;

	if ( ! showStorage && ! hasFeatures ) {
		return null;
	}

	return (
		<Card>
			<CardBody>
				<VStack spacing={ 4 }>
					{ hasFeatures && <PurchaseFeatureItems features={ features } /> }
					{ hasFeatures && showStorage && <hr className="purchase-settings__divider" /> }
					{ showStorage && site && (
						<>
							<SiteStorageStat site={ site } />
							<SiteBandwidthStat site={ site } />
						</>
					) }
				</VStack>
			</CardBody>
		</Card>
	);
}

function getFields( {
	isMutationPending,
	pendingAutoRenew,
	user,
	purchase,
}: {
	isMutationPending?: boolean;
	pendingAutoRenew?: boolean;
	user: User;
	purchase: Purchase;
} ): Field< Purchase >[] {
	if ( isRemoved( purchase ) ) {
		return [];
	}

	// We need to allow auto-renew to be disabled and the payment method to be
	// changed if there might still be upcoming renewal attempts, but if the
	// subscription is past expiration and there are no remaining renewal
	// attempts we don't even want to show those options because they don't
	// have any effect.
	if ( isExpiredWithNoAutoRenewAttemptsLeft( purchase ) ) {
		return [];
	}

	return [
		{
			id: 'is_auto_renew_enabled',
			label: __( 'Enable auto-renew' ),
			Edit: ( { field, data: purchase, onChange } ) => {
				const locale = useLocale();
				const navigate = useNavigate();
				const { getValue } = field;
				const help = ( () => {
					if (
						purchase.is_auto_renew_enabled &&
						purchase.renew_date &&
						isRenewingBeforeExpiration( purchase )
					) {
						const renewDate = formatDate( new Date( purchase.renew_date ), locale, {
							dateStyle: 'long',
						} );
						const isRenewingEarly =
							Boolean( purchase.expiry_date ) &&
							! purchase.is_hundred_year_domain &&
							purchase.renew_date !== purchase.expiry_date;
						if ( ! isRenewingEarly ) {
							// translators: %(date)s is a formatted date string
							return sprintf( __( 'You will be billed on %(date)s' ), { date: renewDate } );
						}
						return createInterpolateElement(
							/* translators: <renewDate/> and <expiryDate/> are formatted dates, e.g. "January 5, 2026". inlineSupportLink is a web link. */
							__(
								'You will be billed on <renewDate/>. Your subscription is paid through <expiryDate/>, but will be renewed prior to that date. <inlineSupportLink>Learn more</inlineSupportLink>'
							),
							{
								renewDate: <span>{ renewDate }</span>,
								expiryDate: (
									<span>
										{ formatDate( new Date( purchase.expiry_date ), locale, {
											dateStyle: 'long',
										} ) }
									</span>
								),
								inlineSupportLink: <InlineSupportLink supportContext="autorenewal" />,
							}
						);
					}
					if ( ! purchase.is_auto_renew_enabled && purchase.expiry_date ) {
						const date = formatDate( new Date( purchase.expiry_date ), locale, {
							dateStyle: 'long',
						} );
						if ( isExpiredOrRemoved( purchase ) ) {
							return sprintf(
								// translators: %(date)s is a formatted expiry date
								__( 'Expired on %(date)s.' ),
								{ date }
							);
						}
						return sprintf(
							// translators: %(date)s is a formatted expiry date
							__( 'Expires on %(date)s.' ),
							{ date }
						);
					}
					return undefined;
				} )();
				if (
					! purchase.is_rechargeable &&
					! purchase.is_iap_purchase &&
					( isAutoRenewToggleDisabled( purchase, user ) || isReceivedGiftStillPrepaid( purchase ) )
				) {
					if ( String( user.ID ) !== String( purchase.user_id ) ) {
						return null;
					}
					return (
						<div className="purchase-settings__action-item-standalone">
							<ActionList.ActionItem
								title={ field.label }
								description={
									isReceivedGiftStillPrepaid( purchase )
										? __(
												'Your gift is prepaid, so you only need a payment method if you want it to renew.'
											)
										: __( 'Auto-renew needs a payment method.' )
								}
								actions={
									<Button
										variant="secondary"
										size="compact"
										onClick={ () =>
											navigate( {
												to: changePaymentMethodRoute.fullPath,
												params: { purchaseId: purchase.ID },
											} )
										}
									>
										{ __( 'Add payment method' ) }
									</Button>
								}
							/>
						</div>
					);
				}
				const showNoPaymentMethodNotice =
					purchase.is_auto_renew_enabled &&
					! purchase.is_rechargeable &&
					! purchase.is_iap_purchase;
				return (
					<VStack spacing={ 3 }>
						<ToggleControl
							__nextHasNoMarginBottom
							label={
								! purchase.is_auto_renew_enabled &&
								isExpiredAndInGracePeriod( purchase ) &&
								purchase.is_jetpack_plan_or_product
									? __( 'Re-activate subscription' )
									: field.label
							}
							checked={ pendingAutoRenew ?? getValue( { item: purchase } ) }
							disabled={ isMutationPending || isAutoRenewToggleDisabled( purchase, user ) }
							onChange={ ( value: boolean ) => onChange( { is_auto_renew_enabled: value } ) }
							help={ help }
						/>
						{ showNoPaymentMethodNotice && (
							<HStack justify="space-between" alignment="center" spacing={ 3 }>
								<span>{ __( 'Will not auto-renew because there is no payment method' ) }</span>
								<Button
									variant="secondary"
									size="compact"
									__next40pxDefaultSize
									onClick={ () =>
										navigate( {
											to: changePaymentMethodRoute.fullPath,
											params: { purchaseId: purchase.ID },
										} )
									}
								>
									{ __( 'Add payment method' ) }
								</Button>
							</HStack>
						) }
					</VStack>
				);
			},
		},
		{
			id: 'purchase_payment_method',
			isVisible: ( item ) => item.is_auto_renew_enabled && item.is_rechargeable,
			Edit: ( { data: purchase } ) => {
				return <PurchasePaymentMethod purchase={ purchase } showUpdateButton />;
			},
		},
	];
}

const form = {
	layout: {
		type: 'regular' as const,
	},
	fields: [
		{
			id: 'autoRenew',
			label: __( 'Manage subscription' ),
			children: [ 'is_auto_renew_enabled', 'purchase_payment_method' ],
		},
	],
};

export function ManageSubscriptionCard( { purchase }: { purchase: Purchase } ) {
	const locale = useLocale();
	const hasEnTranslation = useHasEnTranslation();
	const disableAutoRenewWarning = getDisableAutoRenewWarning( purchase, locale, hasEnTranslation );
	const [ isDisableAutoRenewWarningOpen, setIsDisableAutoRenewWarningOpen ] = useState( false );
	const {
		mutate: setAutoRenew,
		error,
		isPending: isMutationPending,
		variables: pendingAutoRenew,
	} = useMutation(
		withSnackbar( userPurchaseSetAutoRenewQuery(), {
			success: ( _data, { autoRenew } ) => {
				if ( autoRenew ) {
					return __( 'Auto-renew has been enabled.' );
				}
				if (
					disableAutoRenewWarning &&
					hasEnTranslation(
						'Auto-renew has been disabled and your scheduled plan change was cancelled.'
					)
				) {
					return __( 'Auto-renew has been disabled and your scheduled plan change was cancelled.' );
				}
				return __( 'Auto-renew has been disabled.' );
			},
		} )
	);
	const { user } = useAuth();
	const navigate = useNavigate();
	const isSplitCancelRemoveEnabled = useIsSplitCancelRemoveEnabled();

	const disableAutoRenew = () => {
		if ( isSplitCancelRemoveEnabled ) {
			navigate( {
				to: cancelPurchaseRoute.fullPath,
				params: { purchaseId: purchase.ID },
				search: { intent: 'auto-renew' as const },
			} );
			return;
		}
		setAutoRenew( { purchaseId: purchase.ID, autoRenew: false } );
	};

	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}

	// Auto-renew and the payment method are the partner's to manage rather than
	// the customer's, so the whole card goes for a partner-managed subscription.
	// The classic purchases page hides its equivalent block for the same reason.
	if ( purchase.is_partner_managed ) {
		return null;
	}

	if ( isIncludedWithPlan( purchase ) || isOneTimePurchase( purchase ) ) {
		return null;
	}

	// Only the toggle moves ahead of the refetch. The help text and payment method below it wait
	// for the updated purchase, so the card doesn't show a state the server hasn't confirmed yet.
	const fields = getFields( {
		isMutationPending,
		pendingAutoRenew: isMutationPending ? pendingAutoRenew?.autoRenew : undefined,
		user,
		purchase,
	} );
	if ( fields.length === 0 && ! error ) {
		return null;
	}
	return (
		<Card>
			<CardBody>
				<DataForm< Purchase >
					data={ purchase }
					fields={ fields }
					form={ form }
					onChange={ ( newData ) => {
						if ( newData.is_auto_renew_enabled === purchase.is_auto_renew_enabled ) {
							return;
						}
						if ( newData.is_auto_renew_enabled ) {
							setAutoRenew( { purchaseId: purchase.ID, autoRenew: true } );
						} else if ( disableAutoRenewWarning ) {
							setIsDisableAutoRenewWarningOpen( true );
						} else {
							disableAutoRenew();
						}
					} }
				/>

				{ disableAutoRenewWarning && (
					<ConfirmModal
						isOpen={ isDisableAutoRenewWarningOpen }
						__experimentalHideHeader={ ! hasEnTranslation( 'Turn off auto-renew?' ) }
						title={ __( 'Turn off auto-renew?' ) }
						cancelButtonText={
							hasEnTranslation( 'Keep auto-renew' ) ? __( 'Keep auto-renew' ) : undefined
						}
						confirmButtonProps={ {
							label: __( 'Turn off auto-renew' ),
							isDestructive: true,
						} }
						onCancel={ () => setIsDisableAutoRenewWarningOpen( false ) }
						onConfirm={ () => {
							setIsDisableAutoRenewWarningOpen( false );
							disableAutoRenew();
						} }
					>
						{ disableAutoRenewWarning }
					</ConfirmModal>
				) }

				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error.message }
					</Notice>
				) }
			</CardBody>
		</Card>
	);
}

function PurchasePriceCard( { purchase }: { purchase: Purchase } ) {
	const hasEnTranslation = useHasEnTranslation();
	const isCentennial = isCentennialPurchase( purchase );
	// Email plans are billed per mailbox; show the per-mailbox renewal price.
	if ( isEmailPlanManagementEnabled( purchase ) && ! purchase.is_trial_plan ) {
		return <EmailPlanPriceCard purchase={ purchase } />;
	}
	if ( isCentennial ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ formatCurrency( purchase.price_integer, purchase.currency_code, {
					isSmallestUnit: true,
				} ) }
			/>
		);
	}
	// There is no WordPress.com price to show for a subscription the partner bills.
	if ( purchase.is_partner_managed ) {
		return null;
	}
	if ( purchase.is_trial_plan ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ __( 'Free Trial' ) }
			/>
		);
	}
	if ( isReceivedGiftStillPrepaid( purchase ) ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ sprintf(
					// translators: %s is the name of the person who bought the plan as a gift
					__( 'Paid by %s' ),
					purchase.wpcom_gift_buyer_name
				) }
			/>
		);
	}
	if ( isOneTimePurchase( purchase ) ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ formatCurrency( purchase.regular_price_integer, purchase.currency_code, {
					isSmallestUnit: true,
				} ) }
				description={ __( 'Excludes taxes.' ) }
			/>
		);
	}
	const isOffer = purchase.regular_price_integer !== purchase.price_integer;
	const offerText = isOffer
		? /* translators: %(regularPrice)s is a monetary amount that the customer will be charged after this offer ends */
			sprintf( __( 'After the offer ends, the subscription price will be %(regularPrice)s.' ), {
				regularPrice: formatCurrency( purchase.regular_price_integer, purchase.currency_code, {
					isSmallestUnit: true,
					stripZeros: true,
				} ),
			} )
		: '';
	// The offer text describes the current plan, which won't renew if a downgrade is scheduled.
	const renewalNote =
		getDelayedDowngradeRenewalPriceText( purchase, hasEnTranslation ) ?? offerText;
	return (
		<OverviewCard
			icon={ currencyDollar }
			title={ __( 'Renewal price' ) }
			heading={ formatCurrency( purchase.price_integer, purchase.currency_code, {
				isSmallestUnit: true,
			} ) }
			description={
				getBillPeriodLabel( purchase ) + ' ' + __( 'Excludes taxes.' ) + ' ' + renewalNote
			}
		/>
	);
}

function DomainRegistrationAgreement( { purchase }: { purchase: Purchase } ) {
	if ( ! purchase.domain_registration_agreement_url ) {
		return null;
	}
	return (
		<MetadataItem>
			<Link openInNewTab rel="noreferrer" href={ purchase.domain_registration_agreement_url }>
				{ __( 'Domain Registration Agreement' ) }
			</Link>
		</MetadataItem>
	);
}

function getPluginLabel( pluginSlug: string ) {
	switch ( pluginSlug ) {
		case 'vaultpress':
			return __( 'Backups and security scanning API key' );
		case 'akismet':
			return __( 'Akismet Anti-spam API key' );
		default:
			return pluginSlug;
	}
}

function PluginList( { purchase }: { purchase: Purchase } ) {
	const { data: pluginList } = useQuery( siteJetpackKeysQuery( purchase.blog_id ) );
	if ( ! pluginList?.length ) {
		return null;
	}
	return (
		<div>
			{ pluginList.map( ( plugin ) => {
				return (
					<div key={ plugin.slug }>
						<ClipboardInputControl
							label={ getPluginLabel( plugin.slug ) }
							value={ plugin.key }
							readOnly
							__next40pxDefaultSize
						/>
					</div>
				);
			} ) }
		</div>
	);
}

function BBEPurchaseDescription( { purchase }: { purchase: Purchase } ) {
	const { data: isSubmitted } = useQuery( {
		...siteDifmWebsiteContentQuery( purchase.blog_id ),
		select: ( data ) => data.is_website_content_submitted,
	} );
	if ( purchase.product_slug !== WPCOM_DIFM_LITE ) {
		return null;
	}
	if ( ! purchase.site_slug ) {
		return null;
	}
	if ( purchase.price_tier_list.length === 0 || ! purchase.renewal_price_tier_usage_quantity ) {
		return null;
	}

	const [ tier0 ] = purchase.price_tier_list;
	if ( ! tier0.maximum_units ) {
		return null;
	}
	const extraPageCount = purchase.renewal_price_tier_usage_quantity - tier0.maximum_units;

	const BBESupportLink = (
		<Link
			href={ `mailto:services+express@wordpress.com?subject=${ encodeURIComponent(
				`I have a question about my project: ${ purchase.site_slug }`
			) }` }
		>
			{ __( 'Contact us' ) }
		</Link>
	);

	return (
		<div>
			<div>
				{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
				<span>
					{ tier0.maximum_units === 1
						? __( 'A professionally built single page website in 4 business days or less.' )
						: sprintf(
								// translators: numberOfIncludedPages is a number of pages
								__(
									'A professionally built %(numberOfIncludedPages)s-page website in 4 business days or less.'
								),
								{
									numberOfIncludedPages: String( tier0.maximum_units ),
								}
							) }
				</span>{ ' ' }
				{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
				<span>
					{ extraPageCount > 0 &&
						sprintf(
							// translators: %(numberOfPages)d is a number of pages
							_n(
								'This purchase includes %(numberOfPages)d extra page.',
								'This purchase includes %(numberOfPages)d extra pages.',
								extraPageCount ?? 0
							),
							{
								numberOfPages: extraPageCount,
							}
						) }
				</span>
			</div>
			<div>
				{ isSubmitted
					? createInterpolateElement(
							// translators: ContactUs is a link to send an email to support
							__( '<ContactUs /> with any questions or inquiries about your project.' ),
							{
								ContactUs: BBESupportLink,
							}
						)
					: createInterpolateElement(
							// translators: ContactUs is a link to send an email to support and SubmitContent is a link to the signup flow for site creation
							__(
								'<SubmitContent /> for your website build or <ContactUs /> with any questions about your project.'
							),
							{
								SubmitContent: (
									<Link
										href={ wpcomLink(
											`/start/site-content-collection/website-content?siteSlug=${ purchase.site_slug }`
										) }
									>
										{ __( 'Submit content' ) }
									</Link>
								),
								ContactUs: BBESupportLink,
							}
						) }
			</div>
		</div>
	);
}

function DomainTransferInfo( { purchase }: { purchase: Purchase } ) {
	const locale = useLocale();
	const { data: domain } = useQuery( {
		...domainQuery( purchase?.meta ?? '' ),
		enabled: Boolean( purchase.meta ),
	} );
	if ( purchase.product_slug !== DomainProductSlugs.TRANSFER_IN ) {
		return null;
	}
	if ( ! domain ) {
		return null;
	}

	let transferEndDate = null;
	if ( domain.transfer_start_date ) {
		transferEndDate = new Date( domain.transfer_start_date );
		transferEndDate.setDate( transferEndDate.getDate() + 7 ); // Add 7 days.
		transferEndDate = transferEndDate.toISOString();
	}

	if ( domain.last_transfer_error && purchase.site_slug ) {
		return (
			<Text>
				{ createInterpolateElement(
					__(
						'There was an error when initiating your domain transfer. Please <a>see the details or retry</a>.'
					),
					{
						a: (
							<Link
								href={ wpcomLink(
									domainManagementEdit( purchase.site_slug, domain.domain, null )
								) }
							/>
						),
					}
				) }
			</Text>
		);
	}

	if (
		domain.transfer_status === DomainTransferStatus.PENDING_START &&
		purchase.site_slug &&
		purchase.meta
	) {
		return (
			<Text>
				{ createInterpolateElement(
					__( 'You need to <a>start the domain transfer</a> for your domain.' ),
					{
						a: (
							<Link
								href={ wpcomLink(
									domainUseMyDomain(
										purchase.site_slug,
										purchase.meta,
										useMyDomainInputMode.startPendingTransfer
									)
								) }
							/>
						),
					}
				) }
			</Text>
		);
	}

	if ( domain.transfer_status === DomainTransferStatus.CANCELLED ) {
		return (
			<Text>
				{ createInterpolateElement( __( 'Transfer failed. Learn the possible <ReasonsWhy />.' ), {
					LearnMore: (
						<Link
							openInNewTab
							href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
							rel="noopener noreferrer"
						>
							{ __( 'reasons why' ) }
						</Link>
					),
				} ) }
			</Text>
		);
	}

	if ( domain.transfer_status === DomainTransferStatus.PENDING_REGISTRY && transferEndDate ) {
		return (
			<Text>
				{ createInterpolateElement(
					__(
						'The transfer should complete by <TransferFinishDate />. We are waiting for authorization from your current domain provider to proceed. <LearnMore />'
					),
					{
						TransferFinishDate: (
							<strong>
								{ formatDate( new Date( transferEndDate ), locale, { dateStyle: 'long' } ) }
							</strong>
						),
						LearnMore: (
							<Link
								openInNewTab
								href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
								rel="noopener noreferrer"
							>
								{ __( 'Learn more' ) }
							</Link>
						),
					}
				) }
			</Text>
		);
	}

	if ( domain.transfer_status === DomainTransferStatus.PENDING_REGISTRY ) {
		return (
			<Text>
				{ createInterpolateElement(
					__(
						'We are waiting for authorization from your current domain provider to proceed. <LearnMore />'
					),
					{
						LearnMore: (
							<Link
								openInNewTab
								href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
								rel="noopener noreferrer"
							>
								{ __( 'Learn more' ) }
							</Link>
						),
					}
				) }
			</Text>
		);
	}

	if ( transferEndDate ) {
		return (
			<Text>
				{ createInterpolateElement(
					__( 'The transfer should complete by <TransferFinishDate />. <LearnMore />' ),
					{
						TransferFinishDate: (
							<strong>
								{ formatDate( new Date( transferEndDate ), locale, { dateStyle: 'long' } ) }
							</strong>
						),
						LearnMore: (
							<Link
								openInNewTab
								href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
								rel="noopener noreferrer"
							>
								{ __( 'Learn more' ) }
							</Link>
						),
					}
				) }
			</Text>
		);
	}

	return null;
}

function PurchaseSecondSubtitle( { purchase }: { purchase: Purchase } ) {
	if ( purchase.is_domain ) {
		return null;
	}

	if ( purchase.product_slug === DomainProductSlugs.TRANSFER_IN ) {
		return (
			<Text variant="muted">
				{ __(
					'Transfers an existing domain from another provider to WordPress.com, helping you manage your site and domain in one place.'
				) }
			</Text>
		);
	}

	if ( isGoogleWorkspace( purchase ) || isTitanMail( purchase ) ) {
		const description = isTitanMail( purchase )
			? __(
					'Integrated email solution with powerful features. Manage your email and more on any device.'
				)
			: __(
					'Business email with Gmail. Includes other collaboration and productivity tools from Google.'
				);

		if ( purchase.renewal_price_tier_usage_quantity ) {
			return (
				<Text variant="muted">
					{ description }{ ' ' }
					{ sprintf(
						// translators: %(numberOfMailboxes)d is a number of mailboxes and %(domain)s is a domain name
						_n(
							'This purchase is for %(numberOfMailboxes)d mailbox for the domain %(domain)s.',
							'This purchase is for %(numberOfMailboxes)d mailboxes for the domain %(domain)s.',
							purchase.renewal_price_tier_usage_quantity
						),
						{
							numberOfMailboxes: purchase.renewal_price_tier_usage_quantity,
							domain: purchase.meta ?? '',
						}
					) }
				</Text>
			);
		}
		return description;
	}

	if ( purchase.product_slug === WPCOM_DIFM_LITE ) {
		return <BBEPurchaseDescription purchase={ purchase } />;
	}
	return null;
}

function PurchaseSubtitle( { purchase }: { purchase: Purchase } ) {
	if ( purchase.is_domain && isCentennialPurchase( purchase ) && purchase.meta ) {
		return <MetadataItem title={ getTitleForDisplay( purchase ) } />;
	}

	const subtitle = getSubtitleForDisplay( purchase );
	if ( ! subtitle ) {
		return null;
	}

	// For a partner-managed purchase the subtitle is just the product type ("Host
	// Managed Plan" / "Agency Managed Plan"); PartnerManagedNotice carries the
	// "contact the partner" guidance that used to be appended here, where it read
	// as a minor detail next to the action list.
	return <MetadataItem title={ subtitle } />;
}

export default function PurchaseSettings() {
	const { purchaseId } = purchaseSettingsRoute.useParams();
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
				<VStack>
					<PageHeader
						prefix={ <Breadcrumbs length={ 3 } /> }
						title={
							isReceivedGiftPurchase( purchase ) ? (
								<HStack as="span" spacing={ 2 } justify="flex-start" expanded={ false } wrap>
									<span>{ title }</span>
									<ReceivedGiftBadge purchase={ purchase } />
								</HStack>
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
				</VStack>
			}
		>
			<VStack spacing={ 6 }>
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
												to={ purchaseSettingsRoute.fullPath }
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
			</VStack>
		</PageLayout>
	);
}
