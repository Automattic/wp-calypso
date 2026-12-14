import { useTranslate } from 'i18n-calypso';
import { OrderItems } from './order-receipt';
import { SummaryTotals } from './summary-totals';
import type { ReactNode } from 'react';

/**
 * Variant 2's summary: "Summary", the cart's items as short rows
 * in one card (the choices are made in the cards on the left), then the
 * totals in a second card with the step's button under them and the coupon
 * link last. Checkout portals its button into `setSlotEl`. With `plan`
 * (single-page signup), the plan's row is the one it's changed in.
 */
export function SummaryRows( {
	setSlotEl,
	coupon,
	hasItems = true,
	hasIcons = false,
	plan,
}: {
	/** Left out when the button isn't in the totals card. */
	setSlotEl?: ( element: HTMLElement | null ) => void;
	coupon: ReactNode;
	hasItems?: boolean;
	hasIcons?: boolean;
	plan?: ReactNode;
} ) {
	const translate = useTranslate();
	return (
		<div className="checkout-redesign-summary-rows">
			{ hasItems && (
				<>
					<h2 className="checkout-redesign-summary-rows__title">{ translate( 'Summary' ) }</h2>
					<div className="checkout-redesign-summary-rows__card">
						{ plan && <div className="checkout-redesign-summary-rows__plan">{ plan }</div> }
						<OrderItems isAnimated hasIcons={ hasIcons } hasPlans={ ! plan } />
					</div>
				</>
			) }
			<div className="checkout-redesign-summary-rows__card is-totals">
				<SummaryTotals />
				{ setSlotEl && (
					<div ref={ setSlotEl } className="checkout-redesign-summary-rows__action" />
				) }
				{ coupon }
			</div>
		</div>
	);
}
