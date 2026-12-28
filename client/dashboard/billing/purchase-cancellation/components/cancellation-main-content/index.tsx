import { HostingFeatures } from '@automattic/api-core';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf, __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useIntlLocale } from '../../../../app/locale';
import RouterLink from '../../../../components/router-link';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import {
	hasQueryableSite,
	isAkismetProduct,
	isGSuiteOrGoogleWorkspaceProductSlug,
	DisplayVariant,
} from '../../../../utils/purchase';
import { hasHostingFeature } from '../../../../utils/site-features';
import { useIsSplitCancelRemoveEnabled } from '../../../hooks/use-is-split-cancel-remove-enabled';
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
	Site,
	UpgradesCancelFeaturesResponse,
} from '@automattic/api-core';

interface CancellationMainContentProps {
	purchase: Purchase;
	displayVariant: DisplayVariant;
	includedDomainPurchase?: Purchase;
	atomicTransfer?: AtomicTransfer;
	selectedDomain?: Domain;
	site?: Site;
	wpcomDomain?: string | null;
	activeMarketplaceSubscriptions?: Purchase[];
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
	site,
	wpcomDomain,
	activeMarketplaceSubscriptions,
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
	const isSplitCancelRemoveEnabled = useIsSplitCancelRemoveEnabled();
	const locale = useIntlLocale();
	const hasEnTranslation = useHasEnTranslation();
	const atomicTransferDate = atomicTransfer?.created_at
		? formatDate( new Date( atomicTransfer.created_at ), locale )
		: undefined;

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
			getTitle: () =>
				atomicTransferDate &&
				hasEnTranslation(
					'Switch back to the settings and theme your site had on %(atomicTransferDate)s, before plugins, custom themes, or hosting features were enabled.'
				)
					? sprintf(
							/* translators: %(atomicTransferDate)s is a date */
							__(
								'Switch back to the settings and theme your site had on %(atomicTransferDate)s, before plugins, custom themes, or hosting features were enabled.'
							),
							{ atomicTransferDate }
						)
					: __( 'Switch to the settings and theme you had before you upgraded.' ),
		},
	];

	const isAtomicRevert =
		! isJetpack &&
		! isAkismet &&
		! isDomainRegistrationPurchase &&
		purchase.is_plan &&
		Boolean( atomicTransfer?.created_at );
	const defaultChanges = [];
	if ( isAtomicRevert ) {
		defaultChanges.push( ...atomicRevertChanges );
	}

	if ( isSplitCancelRemoveEnabled ) {
		// Non-primary domain forwarding: plan cancellation on a site with a custom primary domain.
		if ( purchase.is_plan && site?.URL && wpcomDomain ) {
			const primaryDomain = new URL( site.URL ).hostname;
			if ( primaryDomain !== wpcomDomain ) {
				defaultChanges.push(
					{
						getSlug: () => 'domainForwarding',
						getTitle: () =>
							sprintf(
								/* translators: %(primaryDomain)s is the custom domain, %(wpcomDomain)s is the WordPress.com subdomain */
								__( '%(primaryDomain)s will start forwarding to %(wpcomDomain)s.' ),
								{ primaryDomain, wpcomDomain }
							),
					},
					{
						getSlug: () => 'domainVisible',
						getTitle: () =>
							sprintf(
								/* translators: %(wpcomDomain)s is the WordPress.com subdomain */
								__(
									'%(wpcomDomain)s will become the address people see when they visit your site.'
								),
								{ wpcomDomain }
							),
					}
				);
			}
		}

		// WordAds ineligibility: plan cancellation on a site enrolled in WordAds.
		if ( purchase.is_plan && site?.options?.wordads ) {
			defaultChanges.push( {
				getSlug: () => 'wordAdsIneligible',
				getTitle: () => __( 'You will become ineligible for the WordAds program.' ),
			} );
		}

		// Marketplace subscription cascade: plan cancellation with active marketplace subscriptions.
		if ( activeMarketplaceSubscriptions && activeMarketplaceSubscriptions.length > 0 ) {
			for ( const sub of activeMarketplaceSubscriptions ) {
				defaultChanges.push( {
					getSlug: () => `marketplace-${ sub.ID }`,
					getTitle: () =>
						sprintf(
							/* translators: %(productName)s is the name of a marketplace subscription */
							__( '%(productName)s will also be removed.' ),
							{ productName: sub.product_name }
						),
				} );
			}
		}

		// Domain deletion consequences: removing a domain registration.
		if ( isDomainRegistrationPurchase ) {
			defaultChanges.push(
				{
					getSlug: () => 'domainServicesUnreachable',
					getTitle: () =>
						sprintf(
							/* translators: %(domain)s is the domain name being deleted */
							__(
								'All services connected to %(domain)s will become unreachable, including email and website.'
							),
							{ domain: purchase.meta ?? '' }
						),
				},
				{
					getSlug: () => 'domainAvailable',
					getTitle: () =>
						sprintf(
							/* translators: %(domain)s is the domain name being deleted */
							__( '%(domain)s will become available for someone else to register.' ),
							{ domain: purchase.meta ?? '' }
						),
				}
			);

			if ( selectedDomain?.is_gravatar_restricted_domain ) {
				defaultChanges.push( {
					getSlug: () => 'gravatarDomain',
					getTitle: () =>
						__(
							'This domain is provided at no cost for your Gravatar profile. If you delete it, you will have to pay full price for another.'
						),
				} );
			}
		}
	}

	// Get features from the API endpoint for this product
	const cancellationFeatures = purchaseCancelFeatures?.features ?? [];

	let showDefaultChanges = false;
	if ( ! isJetpack && ! isAkismet && ! isGSuite && ! isDomainRegistrationPurchase ) {
		showDefaultChanges = true;
	}
	// Under the flag, domain registrations also have warning bullets in defaultChanges.
	if ( isSplitCancelRemoveEnabled && isDomainRegistrationPurchase ) {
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

			{ isAtomicRevert && site && hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) && (
				<Stack direction="column" gap="sm">
					<Text variant="heading-md">
						{ __( 'Would you like to download the backup of your site?' ) }
					</Text>
					<Text render={ <p /> }>
						{ createInterpolateElement(
							__(
								"To make sure you have everything after your plan is deactivated or if you'd like to migrate, you can <backupLink>download a backup</backupLink>."
							),
							{ backupLink: <RouterLink to={ `/sites/${ site.slug }/backups` } /> }
						) }
					</Text>
				</Stack>
			) }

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
