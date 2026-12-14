import { productsQuery } from '@automattic/api-queries';
import {
	isBusinessPlan,
	isEcommercePlan,
	isPersonalPlan,
	isPremiumPlan,
	PRODUCT_JETPACK_ANTI_SPAM,
	PRODUCT_JETPACK_ANTI_SPAM_BI_YEARLY,
	PRODUCT_JETPACK_ANTI_SPAM_MONTHLY,
	PRODUCT_JETPACK_BACKUP_T1_BI_YEARLY,
	PRODUCT_JETPACK_BACKUP_T1_MONTHLY,
	PRODUCT_JETPACK_BACKUP_T1_YEARLY,
	PRODUCT_JETPACK_SCAN,
	PRODUCT_JETPACK_SCAN_BI_YEARLY,
	PRODUCT_JETPACK_SCAN_MONTHLY,
	PRODUCT_JETPACK_SEARCH,
	PRODUCT_JETPACK_SEARCH_BI_YEARLY,
	PRODUCT_JETPACK_SEARCH_MONTHLY,
	PRODUCT_JETPACK_STATS_BI_YEARLY,
	PRODUCT_JETPACK_STATS_MONTHLY,
	PRODUCT_JETPACK_STATS_YEARLY,
} from '@automattic/calypso-products';
import { useQuery } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { InfoTip } from '../info-tip';
import { Tick } from '../tick';
import { formatPrice } from './prices';
import type { Product } from '@automattic/api-core';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

export type PlanExtraId = 'security' | 'spam' | 'backups' | 'stats' | 'search';

/** The product that sells each extra on its own, by the months it's billed for, longest first. */
const SOLD_AS: Record< PlanExtraId, [ months: number, slug: string ][] > = {
	// Jetpack Scan is the malware scanning and the firewall.
	security: [
		[ 24, PRODUCT_JETPACK_SCAN_BI_YEARLY ],
		[ 12, PRODUCT_JETPACK_SCAN ],
		[ 1, PRODUCT_JETPACK_SCAN_MONTHLY ],
	],
	spam: [
		[ 24, PRODUCT_JETPACK_ANTI_SPAM_BI_YEARLY ],
		[ 12, PRODUCT_JETPACK_ANTI_SPAM ],
		[ 1, PRODUCT_JETPACK_ANTI_SPAM_MONTHLY ],
	],
	backups: [
		[ 24, PRODUCT_JETPACK_BACKUP_T1_BI_YEARLY ],
		[ 12, PRODUCT_JETPACK_BACKUP_T1_YEARLY ],
		[ 1, PRODUCT_JETPACK_BACKUP_T1_MONTHLY ],
	],
	stats: [
		[ 24, PRODUCT_JETPACK_STATS_BI_YEARLY ],
		[ 12, PRODUCT_JETPACK_STATS_YEARLY ],
		[ 1, PRODUCT_JETPACK_STATS_MONTHLY ],
	],
	search: [
		[ 24, PRODUCT_JETPACK_SEARCH_BI_YEARLY ],
		[ 12, PRODUCT_JETPACK_SEARCH ],
		[ 1, PRODUCT_JETPACK_SEARCH_MONTHLY ],
	],
};

/**
 * What a plan includes that we also sell on its own, as wordpress.com/pricing
 * lists it. Personal and Premium leave backups out: that page's table says
 * they're included and its questions say they aren't.
 */
export function getPlanExtras( planSlug: string ): PlanExtraId[] {
	if ( isBusinessPlan( planSlug ) || isEcommercePlan( planSlug ) ) {
		return [ 'security', 'spam', 'backups', 'stats', 'search' ];
	}
	if ( isPremiumPlan( planSlug ) ) {
		return [ 'security', 'spam', 'stats', 'search' ];
	}
	if ( isPersonalPlan( planSlug ) ) {
		return [ 'security', 'spam', 'search' ];
	}
	return [];
}

/**
 * What an extra costs on its own for the plan's term, at the longest terms it's
 * sold for: three years is a two-year and a one-year price. Null when a price
 * is missing or in another currency than the cart's.
 */
export function getExtraPrice(
	extra: PlanExtraId,
	months: number,
	currency: string,
	products: Record< string, Product >
): number | null {
	let monthsLeft = months;
	let price = 0;
	for ( const [ termMonths, slug ] of SOLD_AS[ extra ] ) {
		const count = Math.floor( monthsLeft / termMonths );
		if ( ! count ) {
			continue;
		}
		const product = products[ slug ];
		if ( ! product?.cost_smallest_unit || product.currency_code !== currency ) {
			return null;
		}
		price += count * product.cost_smallest_unit;
		monthsLeft -= count * termMonths;
	}
	return price > 0 ? price : null;
}

/**
 * Single-page signup's list of what the plan includes, under its term: each
 * extra with what it costs on its own crossed out, then what they come to.
 * That's kept apart from "You save" in the totals, which is what this order
 * takes off the plan's own price. Nothing shows until every price is there.
 */
export function PlanExtras( { product }: { product: ResponseCartProduct } ) {
	const translate = useTranslate();
	const { data: products } = useQuery( productsQuery( 'jetpack' ) );
	const { currency, product_slug: planSlug } = product;
	const months = Number( product.months_per_bill_period );
	const extras = getPlanExtras( planSlug );
	if ( ! products || ! months || ! extras.length ) {
		return null;
	}

	const labels: Record< PlanExtraId, ReturnType< typeof translate > > = {
		security: translate( 'Malware scanning and firewall' ),
		spam: translate( 'Spam protection' ),
		backups: translate( 'Real-time backups' ),
		stats: translate( 'Advanced site stats' ),
		search: translate( 'Built-in site search' ),
	};
	const rows = extras.flatMap( ( id ) => {
		const price = getExtraPrice( id, months, currency, products );
		return price === null ? [] : [ { id, price } ];
	} );
	if ( rows.length !== extras.length ) {
		return null;
	}
	const total = rows.reduce( ( sum, { price } ) => sum + price, 0 );

	return (
		<div className="checkout-redesign-plan-extras">
			<h3 className="checkout-redesign-plan-extras__title">
				{ translate( 'Included with your plan' ) }
			</h3>
			<ul className="checkout-redesign-plan-extras__list">
				{ rows.map( ( { id, price } ) => (
					<li key={ id }>
						<span>{ labels[ id ] }</span>
						<span className="checkout-redesign-plan-extras__price">
							<s>{ formatPrice( price, currency ) }</s>
							<span>{ formatPrice( 0, currency ) }</span>
						</span>
					</li>
				) ) }
			</ul>
			<div className="checkout-redesign-plan-extras__total">
				<span>
					{ translate( 'Estimated savings' ) }
					<InfoTip label={ String( translate( 'How this is estimated' ) ) }>
						{ translate(
							'What these cost on their own from Jetpack, for the same length of time as your plan.'
						) }
					</InfoTip>
				</span>
				<Tick value={ formatPrice( total, currency ) } />
			</div>
		</div>
	);
}
