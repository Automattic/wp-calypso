import { is100Year, isDomainProduct, isDomainTransfer } from '@automattic/calypso-products';
import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import useEquivalentMonthlyTotals, {
	getSimulatedCostBeforeDiscounts,
} from 'calypso/my-sites/checkout/utils/use-equivalent-monthly-totals';
import { getProductIcon, isNewPlan } from './cart-cards';
import { getDomainDeal } from './cart-cards/domain-deal';
import { useFreeYearNote } from './cart-cards/free-year-note';
import { ProductTile } from './cart-cards/item';
import { formatPrice } from './cart-cards/prices';
import { getRenewalUntil } from './cart-cards/renewal-line';
import { Reveal } from './reveal';
import { useRowsWithLeaving } from './rows-with-leaving';
import { SummaryTotals } from './summary-totals';
import { Tick } from './tick';
import { useRenewalCost } from './use-renewal-cost';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

/**
 * Phones: what the order summary card opens to. A read-only receipt, as
 * The design's: each item with what it cost before and costs today, what it renews
 * at and any first-year note, then the totals in their compact form. The
 * choices stay in the cart cards on the page.
 */
export function OrderReceipt() {
	return (
		<div className="checkout-redesign-receipt">
			<OrderItems />
			<SummaryTotals isCompact />
		</div>
	);
}

/**
 * The cart's items as short rows: name and price, what it renews at, and the
 * first-year deal in green. The phone receipt lists them, and so does
 * Variant 2's summary, where the choices are made in the cards beside it.
 */
export function OrderItems( {
	isAnimated = false,
	hasIcons = false,
	hasPlans = true,
}: {
	isAnimated?: boolean;
	/** Off when the plan has its own row, with its choices, above these. */
	hasPlans?: boolean;
	/** Each row with its product's tile (Variant 2 on a phone, where the cards aren't beside it). */
	hasIcons?: boolean;
} ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const products = hasPlans
		? responseCart.products
		: responseCart.products.filter( ( product ) => ! isNewPlan( product ) );
	const monthlyPrices = useEquivalentMonthlyTotals( responseCart.products );
	const getBefore = ( product: ResponseCartProduct ) =>
		Math.max(
			product.item_subtotal_integer,
			getSimulatedCostBeforeDiscounts( product, monthlyPrices )
		);

	if ( isAnimated ) {
		return (
			<AnimatedOrderItems products={ products } getBefore={ getBefore } hasIcons={ hasIcons } />
		);
	}

	return (
		<ul className="checkout-redesign-order-items">
			{ products.map( ( product ) => (
				<ReceiptItem key={ product.uuid } product={ product } before={ getBefore( product ) } />
			) ) }
		</ul>
	);
}

// A plan keeps its row when its term changes; a domain is its name.
const getItemKey = ( product: ResponseCartProduct ) => product.meta || product.product_name;

/** The rows with an added item growing in and a removed one folding away summary. */
function AnimatedOrderItems( {
	products,
	getBefore,
	hasIcons,
}: {
	products: ResponseCartProduct[];
	getBefore: ( product: ResponseCartProduct ) => number;
	hasIcons: boolean;
} ) {
	const rows = useRowsWithLeaving( products, getItemKey );
	return (
		<div className="checkout-redesign-order-items is-animated">
			{ rows.map( ( { product, isLeaving, isNew } ) => (
				<Reveal key={ getItemKey( product ) } show={ ! isLeaving } appear={ isNew }>
					<ReceiptItem
						as="div"
						product={ product }
						before={ getBefore( product ) }
						hasIcon={ hasIcons }
					/>
				</Reveal>
			) ) }
		</div>
	);
}

function ReceiptItem( {
	product,
	before,
	as: Tag = 'li',
	hasIcon = false,
}: {
	product: ResponseCartProduct;
	before: number;
	as?: 'li' | 'div';
	hasIcon?: boolean;
} ) {
	const translate = useTranslate();
	const getFreeYearNote = useFreeYearNote();
	const getRenewalCost = useRenewalCost();
	const locale = useLocale();
	const { currency } = product;
	const price = product.item_subtotal_integer;
	const months = product.months_per_bill_period;
	const isDomain = isDomainProduct( product ) || isDomainTransfer( product );
	const amount = <strong>{ formatPrice( getRenewalCost( product ), currency ) }</strong>;

	// As the cart cards word them.
	const renewalUntil = getRenewalUntil( product, locale, translate );
	let line;
	if ( renewalUntil ) {
		line = renewalUntil;
	} else if ( product.is_gift_purchase && isDomain ) {
		line = translate( 'Gift' );
	} else if ( product.is_gift_purchase ) {
		const years = Math.max( 1, Math.round( ( months ?? 12 ) / 12 ) );
		line = translate(
			'Gift, one-time payment for %(years)d year',
			'Gift, one-time payment for %(years)d years',
			{ count: years, args: { years } }
		);
	} else if ( is100Year( product ) ) {
		line = translate( 'One-time payment for 100 years' );
	} else if ( isDomainTransfer( product ) ) {
		line = translate( 'Transfer to WordPress.com' );
	} else if ( ! months || product.is_one_time_purchase ) {
		line = translate( 'One-time payment' );
	} else if ( months === 1 ) {
		line = translate( 'Renews at {{amount/}}/month', { components: { amount } } );
	} else if ( months === 12 ) {
		line = translate( 'Renews at {{amount/}}/year', { components: { amount } } );
	} else {
		line = translate( 'Renews at {{amount/}} every %(years)d years', {
			args: { years: months / 12 },
			components: { amount },
		} );
	}

	const deal =
		isDomain && ! product.is_gift_purchase && ! product.is_renewal
			? getDomainDeal( product )
			: undefined;
	let note;
	if ( deal === 'included' ) {
		note = translate( 'Included with your plan' );
	} else if ( deal === 'free-connection' ) {
		note = translate( 'Free with your plan' );
	} else if ( deal === 'free-first-year' ) {
		note = getFreeYearNote( product );
	} else if ( deal === 'sale' ) {
		note = translate( 'On sale for the first year' );
	}

	const details = (
		<>
			<span className="checkout-redesign-receipt__head">
				<span>{ isDomain ? product.meta : product.product_name }</span>
				<span className="checkout-redesign-receipt__price">
					{ before > price && <s>{ formatPrice( before, currency ) }</s> }
					{ Tag === 'div' ? (
						<Tick value={ formatPrice( price, currency ) } />
					) : (
						<span>{ formatPrice( price, currency ) }</span>
					) }
				</span>
			</span>
			<span className="checkout-redesign-receipt__line">{ line }</span>
			{ note && <span className="checkout-redesign-receipt__note">{ note }</span> }
		</>
	);

	return (
		<Tag className={ clsx( 'checkout-redesign-order-items__item', hasIcon && 'has-icon' ) }>
			{ hasIcon ? (
				<>
					<ProductTile icon={ getProductIcon( product ) } />
					<span className="checkout-redesign-order-items__text">{ details }</span>
				</>
			) : (
				details
			) }
		</Tag>
	);
}
