import { isDomainProduct, isPlan } from '@automattic/calypso-products';
import { FormStatus, useFormStatus } from '@automattic/composite-checkout';
import { useShoppingCart } from '@automattic/shopping-cart';
import {
	getCreditsLineItemFromCart,
	getTaxBreakdownLineItemsFromCart,
	isBillingInfoEmpty,
} from '@automattic/wpcom-checkout';
import { Icon, closeSmall } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import useEquivalentMonthlyTotals, {
	getSimulatedCostBeforeDiscounts,
	getSubtotalBeforeDiscounts,
} from 'calypso/my-sites/checkout/utils/use-equivalent-monthly-totals';
import { isNewPlan } from './cart-cards';
import { getDomainDeal } from './cart-cards/domain-deal';
import { usePlanExtras } from './cart-cards/plan-extras';
import { formatTotal } from './cart-cards/prices';
import { Flash } from './flash';
import { useCheckoutRedesignIdeas } from './ideas-context';
import { InfoTip } from './info-tip';
import { SummaryRenewals } from './summary-renewals';
import { useIsTaxPending } from './use-form-tax-location';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

/**
 * The summary's totals under the cart cards: subtotal, tax and credits, then
 * what's due today with the saving under it. The saving is worked out as
 * today's summary works out its discount; signup adds what the plan's extras
 * are worth. Compact, in the phone receipt: tighter rules and a smaller Due
 * today.
 */
export function SummaryTotals( { isCompact = false }: { isCompact?: boolean } ) {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart, removeCoupon } = useShoppingCart( cartKey );
	const { formStatus } = useFormStatus();
	const monthlyPrices = useEquivalentMonthlyTotals( responseCart.products );
	const { currency } = responseCart;
	const { isSignup } = useCheckoutRedesignIdeas();
	const planExtras = usePlanExtras(
		isSignup ? responseCart.products.find( isNewPlan ) : undefined
	);
	const extrasValue = planExtras?.total ?? 0;

	const taxLineItems = getTaxBreakdownLineItemsFromCart( responseCart );
	// The line items drop a whole amount's cents; here every amount keeps them.
	const taxAmounts = responseCart.total_tax_breakdown?.length
		? responseCart.total_tax_breakdown.map( ( item ) => item.tax_collected_integer )
		: [ responseCart.total_tax_integer ];
	const isTaxPending = useIsTaxPending();
	const creditsLineItem = getCreditsLineItemFromCart( responseCart );
	const saving =
		getSubtotalBeforeDiscounts( responseCart, monthlyPrices ) -
		responseCart.sub_total_integer +
		extrasValue;
	const coupon = getAppliedCoupon( responseCart.products );

	// Each deal in its own words: the term's reduction, a free
	// domain, a sale, and the coupon on its own.
	const getDealLabel = ( product: ResponseCartProduct ) => {
		// A renewal's discount in the cart's own words (a prorated renewal,
		// say), as today's line items show it.
		const reason = product.cost_overrides?.find(
			( override ) => override.human_readable_reason
		)?.human_readable_reason;
		if ( product.is_renewal && reason ) {
			return reason;
		}
		if ( isDomainProduct( product ) ) {
			return getDomainDeal( product ) === 'free-first-year'
				? translate( 'Free domain for one year' )
				: translate( 'Sale: %(productName)s', { args: { productName: product.meta } } );
		}
		if ( isPlan( product ) ) {
			const months = product.months_per_bill_period;
			if ( months === 12 ) {
				return translate( 'Price reduction for yearly term' );
			}
			if ( months === 24 ) {
				return translate( 'Price reduction for two-year term' );
			}
			if ( months === 36 ) {
				return translate( 'Price reduction for three-year term' );
			}
		}
		return translate( 'Sale: %(productName)s', { args: { productName: product.product_name } } );
	};
	const savingParts = [
		...responseCart.products.flatMap( ( product ) => {
			const amount =
				Math.max(
					product.item_subtotal_integer,
					getSimulatedCostBeforeDiscounts( product, monthlyPrices )
				) -
				product.item_subtotal_integer -
				( product.coupon_savings_integer ?? 0 );
			// An upgrade's credit from the current plan is its own saving, not the term's.
			const upgradeCredit = Math.min(
				amount,
				( product.cost_overrides ?? [] )
					.filter( ( override ) => override.override_code === 'recent-plan-proration' )
					.reduce(
						( total, override ) =>
							total + override.old_subtotal_integer - override.new_subtotal_integer,
						0
					)
			);
			return [
				{ label: getDealLabel( product ), amount: amount - upgradeCredit },
				{ label: translate( 'Upgrade credit' ), amount: upgradeCredit },
			];
		} ),
		{
			label: responseCart.coupon
				? translate( 'Coupon: %(code)s', { args: { code: responseCart.coupon } } )
				: translate( 'Coupon' ),
			amount: coupon?.amount ?? 0,
		},
		{ label: translate( 'Included with your plan' ), amount: extrasValue },
	].filter( ( part ) => part.amount > 0 );
	const subtotal = responseCart.sub_total_integer + ( coupon?.amount ?? 0 );
	const savingLine = saving > 0 && (
		<p className="checkout-redesign-totals__saving">
			{ translate( 'You save %(amount)s on this order', {
				args: { amount: formatTotal( saving, currency ) },
			} ) }
			<InfoTip label={ String( translate( 'How you save' ) ) }>
				{ savingParts.map( ( part, index ) => (
					<span key={ index } className="checkout-redesign-info-tip__row">
						<span>{ part.label }</span>
						<span>{ formatTotal( part.amount, currency ) }</span>
					</span>
				) ) }
			</InfoTip>
		</p>
	);

	return (
		<div
			className={ clsx( 'checkout-redesign-totals', isCompact && 'is-compact' ) }
			data-loading={ formStatus === FormStatus.VALIDATING || undefined }
		>
			<dl className="checkout-redesign-totals__lines">
				<div>
					<dt>{ translate( 'Subtotal' ) }</dt>
					<dd>
						<Flash value={ subtotal }>{ formatTotal( subtotal, currency ) }</Flash>
					</dd>
				</div>
				{ coupon && responseCart.coupon && (
					<div>
						<dt className="checkout-redesign-totals__coupon">
							{ translate( 'Coupon: %(code)s', { args: { code: responseCart.coupon } } ) }
							{ coupon.percent && (
								<span>
									{ translate( '%(percent)s%% off', { args: { percent: coupon.percent } } ) }
								</span>
							) }
							{ ! responseCart.has_auto_renew_coupon_been_automatically_applied && (
								<button
									type="button"
									aria-label={ String( translate( 'Remove coupon' ) ) }
									disabled={ formStatus !== FormStatus.READY }
									onClick={ () => removeCoupon().catch( () => undefined ) }
								>
									<Icon icon={ closeSmall } size={ 16 } />
								</button>
							) }
						</dt>
						<dd className="is-discount">−{ formatTotal( coupon.amount, currency ) }</dd>
					</div>
				) }
				{ taxLineItems.map( ( taxLineItem, index ) => (
					<div key={ taxLineItem.id } className="is-tax">
						<dt>{ taxLineItem.label }</dt>
						<dd>
							<Flash value={ taxLineItem.formattedAmount }>
								{ formatTotal( taxAmounts[ index ] ?? 0, currency ) }
							</Flash>
						</dd>
					</div>
				) ) }
				{ ( isBillingInfoEmpty( responseCart ) || ( ! taxLineItems.length && isTaxPending ) ) && (
					<div className="is-tax">
						<dt>{ translate( 'Tax' ) }</dt>
						<dd>{ translate( 'To be calculated' ) }</dd>
					</div>
				) }
				{ creditsLineItem && responseCart.sub_total_integer > 0 && (
					<div>
						<dt>{ creditsLineItem.label }</dt>
						<dd>{ creditsLineItem.formattedAmount }</dd>
					</div>
				) }
			</dl>
			<div className="checkout-redesign-totals__due">
				<span>{ translate( 'Due today' ) }</span>
				<span>
					<Flash value={ responseCart.total_cost_integer } strong>
						{ formatTotal( responseCart.total_cost_integer, currency ) }
					</Flash>
				</span>
			</div>
			{ savingLine }
			<SummaryRenewals />
		</div>
	);
}

/**
 * What an applied coupon takes off, from each item's own coupon saving, and
 * the share it takes off when that's the same for every item it applies to.
 */
function getAppliedCoupon( products: ResponseCartProduct[] ) {
	const discounted = products.filter( ( product ) => ( product.coupon_savings_integer ?? 0 ) > 0 );
	if ( ! discounted.length ) {
		return null;
	}
	const percents = discounted.map( ( product ) => {
		const saving = product.coupon_savings_integer ?? 0;
		return Math.round( ( saving / ( product.item_subtotal_integer + saving ) ) * 100 );
	} );
	return {
		amount: discounted.reduce(
			( sum, product ) => sum + ( product.coupon_savings_integer ?? 0 ),
			0
		),
		percent: percents.every( ( percent ) => percent === percents[ 0 ] ) ? percents[ 0 ] : null,
	};
}
