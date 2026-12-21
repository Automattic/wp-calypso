import { useHasEnTranslation } from '@automattic/i18n-utils';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { ActionList } from '../../../../components/action-list';
import {
	isDotcomPlan,
	isExpiredOrRemoved,
	isWithinRefundWindowDowngradeEligible,
} from '../../../../utils/purchase';
import { getPlanChangeReturnUrls } from '../../../../utils/site-url';
import { useIsOnSale } from '../../hooks/use-is-on-sale';
import {
	getNonPlanUpgradeAction,
	getPlanChangeAction,
	getUpgradeControlLabel,
	upgradePurchase,
} from '../../utils';
import type { Purchase } from '@automattic/api-core';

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
