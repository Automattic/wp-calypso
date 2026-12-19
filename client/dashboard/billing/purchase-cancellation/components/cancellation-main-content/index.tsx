import { sprintf, __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import {
	hasQueryableSite,
	isAkismetProduct,
	isGSuiteOrGoogleWorkspaceProductSlug,
	DisplayVariant,
} from '../../../../utils/purchase';
import { willShowDomainOptionsRadioButtons } from '../../utils/will-show-domain-options-radio-buttons';
import CancelPurchaseDomainOptions from '../domain-options';
import CancelPurchaseFeatureList from '../feature-list';
import GSuiteAccessMessage from '../gsuite-access-message';
import PlanProductRevertContent from '../plan-product-revert-content';
import BackupRetentionOptionOnCancelPurchase from '../retention-option-on-cancel-purchase';
import type { CancelPurchaseState } from '../../types';
import type {
	Purchase,
	Domain,
	AtomicTransfer,
	UpgradesCancelFeaturesResponse,
} from '@automattic/api-core';

interface CancellationMainContentProps {
	purchase: Purchase;
	displayVariant: DisplayVariant;
	includedDomainPurchase?: Purchase;
	atomicTransfer?: AtomicTransfer;
	selectedDomain?: Domain;
	state: CancelPurchaseState;
	purchaseCancelFeatures?: UpgradesCancelFeaturesResponse;
	isBusy?: boolean;
	onCancelConfirmationStateChange: ( newState: Partial< CancelPurchaseState > ) => void;
	onDomainConfirmationChange: ( checked: boolean ) => void;
	onCustomerConfirmedUnderstandingChange: ( checked: boolean ) => void;
	onKeepSubscriptionClick: () => void;
	onCancelClick?: () => void;
}

export default function CancellationMainContent( {
	purchase,
	displayVariant,
	includedDomainPurchase,
	atomicTransfer,
	selectedDomain,
	state,
	purchaseCancelFeatures,
	isBusy,
	onCancelConfirmationStateChange,
	onDomainConfirmationChange,
	onCustomerConfirmedUnderstandingChange,
	onKeepSubscriptionClick,
	onCancelClick,
}: CancellationMainContentProps ) {
	const isJetpack = purchase.is_jetpack_plan_or_product;
	const isAkismet = isAkismetProduct( purchase );
	const isDomainRegistrationPurchase = purchase && purchase.is_domain_registration;
	const isGSuite = isGSuiteOrGoogleWorkspaceProductSlug( purchase.product_slug );

	const atomicRevertChanges = [
		{
			getSlug: () => 'primarySite',
			getTitle: () => __( 'Set your site to private.' ),
		},
		{
			getSlug: () => 'primaryDomain',
			getTitle: () =>
				/* translators: %(domainName)s is a domain name */
				sprintf( __( 'Use %(domainName)s as your primary domain' ), {
					domainName: purchase.domain,
				} ),
		},
		{
			getSlug: () => 'removeThemesPluginsData',
			getTitle: () => __( 'Remove your installed themes, plugins, and their data.' ),
		},
		{
			getSlug: () => 'revertThemesAndSettings',
			getTitle: () => __( 'Switch to the settings and theme you had before you upgraded.' ),
		},
	];

	const defaultChanges = [];
	if (
		! isJetpack &&
		! isAkismet &&
		! isDomainRegistrationPurchase &&
		purchase.is_plan &&
		Boolean( atomicTransfer?.created_at )
	) {
		defaultChanges.push( ...atomicRevertChanges );
	}

	// Get features from the API endpoint for this product
	const cancellationFeatures = purchaseCancelFeatures?.features ?? [];

	let showDefaultChanges = false;
	if ( ! isJetpack && ! isAkismet && ! isGSuite && ! isDomainRegistrationPurchase ) {
		showDefaultChanges = true;
	}

	const cancellationChanges = showDefaultChanges ? defaultChanges : [];

	// Check if we should show domain options inline (when they don't need radio buttons)
	const shouldShowDomainOptionsInline =
		includedDomainPurchase &&
		! willShowDomainOptionsRadioButtons( includedDomainPurchase, purchase );

	return (
		<Stack direction="column" gap="xl">
			{ shouldShowDomainOptionsInline && (
				<CancelPurchaseDomainOptions
					includedDomainPurchase={ includedDomainPurchase }
					cancelBundledDomain={ false }
					purchase={ purchase }
					onCancelConfirmationStateChange={ onCancelConfirmationStateChange }
					isLoading={ false }
				/>
			) }

			{ includedDomainPurchase && atomicTransfer?.created_at && ! purchase.is_refundable && (
				<h2 className="formatted-header__title formatted-header__title--cancellation-flow">
					{ __( 'What happens when you cancel' ) }
				</h2>
			) }

			{ hasQueryableSite( purchase ) && (
				<BackupRetentionOptionOnCancelPurchase siteId={ purchase.blog_id } purchase={ purchase } />
			) }

			{ /* Cancel and auto-renew only: the message is worded around cancelling and counts
			    the grace period from expiry, neither of which applies to an immediate removal. */ }
			{ isGSuite && displayVariant !== 'remove' && (
				<GSuiteAccessMessage purchase={ purchase } selectedDomain={ selectedDomain } />
			) }

			<CancelPurchaseFeatureList
				purchase={ purchase }
				displayVariant={ displayVariant }
				cancellationFeatures={ cancellationFeatures }
				cancellationChanges={ cancellationChanges }
			/>

			<PlanProductRevertContent
				purchase={ purchase }
				displayVariant={ displayVariant }
				includedDomainPurchase={ includedDomainPurchase }
				state={ state }
				isBusy={ isBusy }
				onDomainConfirmationChange={ onDomainConfirmationChange }
				onCustomerConfirmedUnderstandingChange={ onCustomerConfirmedUnderstandingChange }
				onKeepSubscriptionClick={ onKeepSubscriptionClick }
				onCancelClick={ onCancelClick }
			/>
		</Stack>
	);
}
