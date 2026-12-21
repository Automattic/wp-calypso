import { hasAmountAvailableToRefund } from '../../../../utils/purchase';
import RefundEligibilityNotice from '../refund-eligibility-notice';
import TimeRemainingNotice from '../time-remaining-notice';
import type { CancelIntent, DisplayVariant } from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

/**
 * The notice above the cancel flow before the survey starts: the refund the
 * purchase is eligible for, or else the time left on it.
 */
export default function CancelPurchaseNotice( {
	displayVariant,
	purchase,
	intent,
}: {
	displayVariant: DisplayVariant;
	purchase: Purchase;
	intent: CancelIntent | null;
} ) {
	// Intent-cancel with a refund (flag-on) → promo notice with inline link to
	// switch the user into the remove flow.
	if ( displayVariant === 'cancel' && hasAmountAvailableToRefund( purchase ) ) {
		return <RefundEligibilityNotice mode="refund-eligibility" purchase={ purchase } />;
	}

	// Intent-remove with a refund → confirmed refund-amount notice (no CTA).
	if ( displayVariant === 'remove' && hasAmountAvailableToRefund( purchase ) ) {
		return <RefundEligibilityNotice mode="confirmed" purchase={ purchase } />;
	}

	// Everything else → time-remaining notice (itself suppressed on
	// the Remove variant via its own displayVariant check).
	return (
		<TimeRemainingNotice
			purchase={ purchase }
			displayVariant={ displayVariant }
			intent={ intent }
		/>
	);
}
