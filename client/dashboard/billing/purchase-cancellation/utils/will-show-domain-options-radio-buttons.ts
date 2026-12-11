import type { Purchase } from '@automattic/api-core';

/**
 * Whether the cancel flow offers to keep or cancel the domain bundled with a plan.
 */
export function willShowDomainOptionsRadioButtons(
	includedDomainPurchase: Purchase,
	purchase: Purchase
) {
	return (
		includedDomainPurchase.is_domain_registration &&
		purchase.is_refundable &&
		!! includedDomainPurchase.cost_to_unbundle_display &&
		includedDomainPurchase.is_within_initial_refund_window
	);
}
