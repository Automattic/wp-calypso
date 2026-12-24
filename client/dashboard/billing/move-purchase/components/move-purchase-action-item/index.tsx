import { sitesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { billingPurchaseMoveRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/move/route';
import { ActionList } from '../../../../components/action-list';
import { isDotcomPlan } from '../../../../utils/purchase';
import { canManageSite } from '../../../../utils/site-permissions';
import {
	isPurchaseMovableToAnotherSite,
	isSiteListedAsTarget,
	useIsPurchaseSiteTransferEnabled,
} from '../../utils/eligibility';
import type { Purchase } from '@automattic/api-core';

/**
 * Offers to move the purchase to another of the owner's sites. Shown only when
 * they have another site to list as a target, even one it can't move to, since
 * the move flow explains why and offers help.
 */
export function MovePurchaseActionItem( { purchase }: { purchase: Purchase } ) {
	const isEnabled = useIsPurchaseSiteTransferEnabled();
	const { user } = useAuth();
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();

	const isEligible =
		isEnabled &&
		String( user.ID ) === String( purchase.user_id ) &&
		isPurchaseMovableToAnotherSite( purchase );

	const { data: sites = [] } = useQuery( { ...sitesQuery(), enabled: isEligible } );
	const hasTargetSite = sites.some(
		( site ) => canManageSite( site ) && isSiteListedAsTarget( purchase, site )
	);

	if ( ! isEligible || ! hasTargetSite ) {
		return null;
	}

	return (
		<ActionList.ActionItem
			title={
				// translators: Moving a subscription, such as a plan or domain, to a different site.
				_x( 'Move to another site', 'subscription site transfer' )
			}
			description={
				isDotcomPlan( purchase )
					? __( 'Bought this plan for the wrong site? Move it, and its domain, to another site.' )
					: __( 'Bought this domain for the wrong site? Move it, and its email, to another site.' )
			}
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_site_transfer_click', {
							product_slug: purchase.product_slug,
						} );
						navigate( {
							to: billingPurchaseMoveRoute.fullPath,
							params: { purchaseId: purchase.ID },
						} );
					} }
				>
					{
						// translators: Button that opens the screen for moving a subscription, such as a plan or domain, to another site.
						_x( 'Move', 'subscription site transfer' )
					}
				</Button>
			}
		/>
	);
}
