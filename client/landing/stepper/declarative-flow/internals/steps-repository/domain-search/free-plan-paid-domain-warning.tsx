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

type WarningProps = {
	domainItem: MinimalRequestCartProduct;
	onClose: () => void;
	/** Keep the picked domain, on Free when no plan is given. */
	onKeepDomain: ( planSlug?: PlanSlug ) => void;
	/** Drop the paid domain for a free `.wordpress.com` address. */
	onUseFreeSubdomain: ( subdomain: string ) => void;
};

type Props = Omit< WarningProps, 'domainItem' > & {
	/** The domain to warn about; nothing shows until there is one. */
	domainItem?: MinimalRequestCartProduct;
	onPricesReady: ( ready: boolean ) => void;
};

const UPSELL_PLANS: PlanSlug[] = [ PLAN_PERSONAL, PLAN_PREMIUM ];

/**
 * The plans grid's warning for Free with a paid domain, shown on the domain step for visits that
 * preselected Free and so never reach the grid. Mounted for the whole step, so prices load before
 * the visitor asks for the warning.
 */
export default function FreePlanPaidDomainWarning( {
	domainItem,
	onPricesReady,
	...props
}: Props ) {
	const siteId = useSelector( getSelectedSiteId );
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

	useEffect( () => {
		onPricesReady( arePricesReady );
	}, [ arePricesReady, onPricesReady ] );

	return domainItem && arePricesReady ? <Warning domainItem={ domainItem } { ...props } /> : null;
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
