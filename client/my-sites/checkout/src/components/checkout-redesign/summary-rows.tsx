import { useTranslate } from 'i18n-calypso';
import { OrderItems } from './order-receipt';
import { SummaryTotals } from './summary-totals';
import type { ReactNode } from 'react';

/**
 * Variant 2's summary: "Summary", the cart's items as short rows
 * in one card (the choices are made in the cards on the left), then the
 * totals in a second card with the step's button under them and the coupon
 * link last. Checkout portals its button into `setSlotEl`.
 */
export function SummaryRows( {
	setSlotEl,
	coupon,
	hasItems = true,
	hasIcons = false,
}: {
	setSlotEl: ( element: HTMLElement | null ) => void;
	coupon: ReactNode;
	hasItems?: boolean;
	hasIcons?: boolean;
} ) {
	const translate = useTranslate();
	return (
		<div className="checkout-redesign-summary-rows">
			{ hasItems && (
				<>
					<h2 className="checkout-redesign-summary-rows__title">{ translate( 'Summary' ) }</h2>
					<div className="checkout-redesign-summary-rows__card">
						<OrderItems isAnimated hasIcons={ hasIcons } />
					</div>
				</>
			) }
			<div className="checkout-redesign-summary-rows__card is-totals">
				<SummaryTotals />
				<div ref={ setSlotEl } className="checkout-redesign-summary-rows__action" />
				{ coupon }
			</div>
		</div>
	);
}
