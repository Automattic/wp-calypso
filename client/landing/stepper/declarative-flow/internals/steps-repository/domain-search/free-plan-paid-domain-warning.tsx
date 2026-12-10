import {
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM,
	isDomainMoveInternal,
	isDomainTransfer,
} from '@automattic/calypso-products';
import { Dialog } from '@automattic/components';
import { Plans } from '@automattic/data-stores';
import { ONBOARDING_FLOW } from '@automattic/onboarding';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect } from 'react';
import PlanUpsellModal from 'calypso/my-sites/plans-features-main/components/plan-upsell-modal';
import { useModalResolutionCallback } from 'calypso/my-sites/plans-features-main/components/plan-upsell-modal/hooks/use-modal-resolution-callback';
import useCheckPlanAvailabilityForPurchase from 'calypso/my-sites/plans-features-main/hooks/use-check-plan-availability-for-purchase';
import { useGetFreeSubdomainSuggestion } from 'calypso/my-sites/plans-features-main/hooks/use-suggested-free-domain-from-paid-domain';
import { useSelector } from 'calypso/state';
import getSelectedSiteId from 'calypso/state/ui/selectors/get-selected-site-id';
import type { PlanSlug } from '@automattic/calypso-products';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

type WarningProps = {
	domainItem: MinimalRequestCartProduct;
	onClose: () => void;
	/** Keep the picked domain, on Free when no plan is given. */
	onKeepDomain: ( planSlug?: PlanSlug ) => void;
	onUseFreeSubdomain: ( subdomain: string, isDomainRetained: boolean ) => void;
};

type Props = Omit< WarningProps, 'domainItem' > & {
	/** The domain to warn about; nothing shows until there is one. */
	domainItem?: MinimalRequestCartProduct;
};

const UPSELL_PLANS: PlanSlug[] = [ PLAN_PERSONAL, PLAN_PREMIUM ];

/**
 * The plans grid's warning for Free with a paid domain, shown on the domain step for visits that
 * preselected Free and so never reach the grid. Mounted for the whole step, so prices load before
 * the visitor asks for the warning.
 */
export default function FreePlanPaidDomainWarning( { domainItem, ...props }: Props ) {
	const { __ } = useI18n();
	const siteId = useSelector( getSelectedSiteId );
	const plans = Plans.usePlans( { coupon: undefined } );
	const sitePlans = Plans.useSitePlans( { siteId, coupon: undefined } );
	const pricingMeta = Plans.usePricingMetaForGridPlans( {
		planSlugs: UPSELL_PLANS,
		siteId,
		coupon: undefined,
		useCheckPlanAvailabilityForPurchase,
	} );

	// The warning quotes these prices, and falls back to 0 when a request fails or is pending.
	const arePricesReady = UPSELL_PLANS.every(
		( planSlug ) => ( pricingMeta?.[ planSlug ]?.originalPrice.monthly ?? 0 ) > 0
	);

	if ( ! domainItem ) {
		return null;
	}
	if ( arePricesReady ) {
		return <Warning domainItem={ domainItem } { ...props } />;
	}

	const isLoading = plans.isFetching || sitePlans.isFetching;
	return (
		<Dialog
			isVisible
			showCloseIcon
			labelledby="free-plan-prices-status"
			onClose={ props.onClose }
			buttons={ [
				{
					action: 'retry',
					label: __( 'Try again' ),
					disabled: isLoading,
					onClick: () => {
						void plans.refetch();
						if ( siteId ) {
							void sitePlans.refetch();
						}
					},
				},
			] }
		>
			<p id="free-plan-prices-status" role="status">
				{ isLoading ? __( 'Loading plan prices…' ) : __( 'We couldn’t load plan prices.' ) }
			</p>
		</Dialog>
	);
}

function Warning( { domainItem, onClose, onKeepDomain, onUseFreeSubdomain }: WarningProps ) {
	const paidDomainName = domainItem.meta ?? null;
	const isDomainMove = isDomainMoveInternal( domainItem );
	const isConnectedDomainMove =
		isDomainMove &&
		!! ( domainItem.extra as { is_connected_domain_move?: boolean } | undefined )
			?.is_connected_domain_move;

	const modalType = useModalResolutionCallback( {
		flowName: ONBOARDING_FLOW,
		paidDomainName,
		isDomainMove,
		isConnectedDomainMove,
	} )( PLAN_FREE );

	const { wpcomFreeDomainSuggestion, invalidateDomainSuggestionCache } =
		useGetFreeSubdomainSuggestion( paidDomainName );

	// Nothing to warn about: carry on as if the dialog had never been needed.
	useEffect( () => {
		if ( ! modalType ) {
			onKeepDomain();
		}
	}, [ modalType, onKeepDomain ] );

	if ( ! modalType ) {
		return null;
	}

	return (
		<PlanUpsellModal
			isModalOpen
			modalType={ modalType }
			paidDomainName={ paidDomainName ?? undefined }
			generatedWPComSubdomain={ wpcomFreeDomainSuggestion }
			isDomainTransfer={ isDomainTransfer( domainItem ) }
			isConnectedDomainMove={ isConnectedDomainMove }
			onClose={ onClose }
			onFreePlanSelected={ ( isDomainRetained = false ) => {
				// The suggested subdomain is about to be claimed, so it must not be offered again.
				invalidateDomainSuggestionCache();

				const subdomain = wpcomFreeDomainSuggestion.result?.domain_name;

				if ( subdomain ) {
					onUseFreeSubdomain( subdomain, isDomainRetained );
				}
			} }
			onPlanSelected={ ( planSlug ) => {
				invalidateDomainSuggestionCache();
				onKeepDomain( planSlug );
			} }
		/>
	);
}
