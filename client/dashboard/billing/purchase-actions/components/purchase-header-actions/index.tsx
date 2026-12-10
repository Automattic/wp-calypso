import { Button } from '@wordpress/components';
import { PageHeader } from '../../../../components/page-header';
import { isEmailPlanManagementEnabled } from '../../../../emails/email-plans/components/email-plan';
import { usePurchaseHeaderActions } from '../../hooks/use-purchase-header-actions';
import PurchaseActionMenu from './purchase-action-menu';
import type { Purchase } from '@automattic/api-core';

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
