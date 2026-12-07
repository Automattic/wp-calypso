import {
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM,
	isDomainMoveInternal,
	isDomainTransfer,
} from '@automattic/calypso-products';
import { Plans } from '@automattic/data-stores';
import { ONBOARDING_FLOW } from '@automattic/onboarding';
import { useEffect } from 'react';
import PlanUpsellModal from 'calypso/my-sites/plans-features-main/components/plan-upsell-modal';
import { useModalResolutionCallback } from 'calypso/my-sites/plans-features-main/components/plan-upsell-modal/hooks/use-modal-resolution-callback';
import useCheckPlanAvailabilityForPurchase from 'calypso/my-sites/plans-features-main/hooks/use-check-plan-availability-for-purchase';
import { useGetFreeSubdomainSuggestion } from 'calypso/my-sites/plans-features-main/hooks/use-suggested-free-domain-from-paid-domain';
import { useSelector } from 'calypso/state';
import getSelectedSiteId from 'calypso/state/ui/selectors/get-selected-site-id';
import type { PlanSlug } from '@automattic/calypso-products';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

type Props = {
	domainItem: MinimalRequestCartProduct;
	onClose: () => void;
	/** Keep the picked domain, on Free when no plan is given. */
	onKeepDomain: ( planSlug?: PlanSlug ) => void;
	/** Drop the paid domain for a free `.wordpress.com` address. */
	onUseFreeSubdomain: ( subdomain: string ) => void;
};

/**
 * The plans grid's warning for Free with a paid domain, shown on the domain step for visits that
 * preselected Free and so never reach the grid.
 */
export default function FreePlanPaidDomainWarning( {
	domainItem,
	onClose,
	onKeepDomain,
	onUseFreeSubdomain,
}: Props ) {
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

	const siteId = useSelector( getSelectedSiteId );

	// The popup quotes a price of 0 until plan prices load, so it waits for them.
	const pricingMeta = Plans.usePricingMetaForGridPlans( {
		planSlugs: [ PLAN_PERSONAL, PLAN_PREMIUM ],
		siteId,
		coupon: undefined,
		useCheckPlanAvailabilityForPurchase,
	} );

	// Nothing to warn about: carry on as if the dialog had never been needed.
	useEffect( () => {
		if ( ! modalType ) {
			onKeepDomain();
		}
	}, [ modalType, onKeepDomain ] );

	if ( ! modalType || ! pricingMeta ) {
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
			onFreePlanSelected={ ( isDomainRetained ) => {
				// The suggested subdomain is about to be claimed, so it must not be offered again.
				invalidateDomainSuggestionCache();

				if ( isDomainRetained ) {
					return onKeepDomain();
				}

				const subdomain = wpcomFreeDomainSuggestion.result?.domain_name;

				if ( subdomain ) {
					onUseFreeSubdomain( subdomain );
				}
			} }
			onPlanSelected={ ( planSlug ) => {
				invalidateDomainSuggestionCache();
				onKeepDomain( planSlug );
			} }
		/>
	);
}
