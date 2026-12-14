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
import { formatPrice, formatTotal } from './prices';
import type { Product } from '@automattic/api-core';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

/** An extra with a price of its own. */
type SoldExtraId = 'security' | 'spam' | 'backups' | 'stats' | 'search';

export type PlanExtraId = SoldExtraId | 'support';

/**
 * What premium support is valued at for a year, in US cents. It's our estimate:
 * nothing sells it on its own, so there's no price to fetch.
 */
const SUPPORT_VALUE_PER_YEAR = 30000;

/** The product that sells each extra on its own, by the months it's billed for, longest first. */
const SOLD_AS: Record< SoldExtraId, [ months: number, slug: string ][] > = {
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
 * What a plan includes that we can put a price on, as wordpress.com/pricing
 * lists it. Personal and Premium leave backups out: that page's table says
 * they're included and its questions say they aren't.
 */
export function getPlanExtras( planSlug: string ): PlanExtraId[] {
	if ( isBusinessPlan( planSlug ) || isEcommercePlan( planSlug ) ) {
		return [ 'security', 'spam', 'backups', 'stats', 'search', 'support' ];
	}
	if ( isPremiumPlan( planSlug ) ) {
		return [ 'security', 'spam', 'stats', 'search', 'support' ];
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
	extra: SoldExtraId,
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

/** Premium support's value for the plan's term, or null outside US dollars. */
export function getSupportValue( months: number, currency: string ) {
	return currency === 'USD' ? Math.round( ( SUPPORT_VALUE_PER_YEAR * months ) / 12 ) : null;
}

/**
 * The plan's extras with what each would cost on its own for its term, and what
 * they come to. Null until every price is there. Premium support is the
 * exception: its value is only in dollars, so other currencies leave it out.
 */
export function usePlanExtras( product?: ResponseCartProduct ) {
	const extras = getPlanExtras( product?.product_slug ?? '' );
	const { data: products } = useQuery( {
		...productsQuery( 'jetpack' ),
		enabled: extras.length > 0,
	} );
	const months = Number( product?.months_per_bill_period );
	if ( ! product || ! products || ! months || ! extras.length ) {
		return null;
	}
	const rows: { id: PlanExtraId; price: number }[] = [];
	for ( const id of extras ) {
		const price =
			id === 'support'
				? getSupportValue( months, product.currency )
				: getExtraPrice( id, months, product.currency, products );
		if ( price !== null ) {
			rows.push( { id, price } );
		} else if ( id !== 'support' ) {
			return null;
		}
	}
	return { rows, total: rows.reduce( ( sum, { price } ) => sum + price, 0 ) };
}

/**
 * Single-page signup's list of what the plan includes, under its term: each
 * extra with what it costs on its own crossed out. What they come to is the
 * totals' "You save" (`PlanExtrasSaving`), away from the plan's own price.
 */
export function PlanExtras( { product }: { product: ResponseCartProduct } ) {
	const translate = useTranslate();
	const extras = usePlanExtras( product );
	if ( ! extras ) {
		return null;
	}

	const labels: Record< PlanExtraId, ReturnType< typeof translate > > = {
		security: translate( 'Malware scanning and firewall' ),
		spam: translate( 'Spam protection' ),
		backups: translate( 'Real-time backups' ),
		stats: translate( 'Advanced site stats' ),
		search: translate( 'Built-in site search' ),
		support: translate( 'Premium support' ),
	};
	const hasSupport = extras.rows.some( ( { id } ) => id === 'support' );

	return (
		<div className="checkout-redesign-plan-extras">
			<h3 className="checkout-redesign-plan-extras__title">
				{ translate( 'Included with your plan' ) }
				<InfoTip label={ String( translate( 'How these are estimated' ) ) }>
					<span>
						{ translate(
							'Estimated from what Jetpack charges for similar features on their own, for the same length of time as your plan.'
						) }
					</span>
					{ hasSupport && (
						<span>
							{ translate( 'Premium support is valued at %(price)s a year.', {
								args: { price: formatPrice( SUPPORT_VALUE_PER_YEAR, 'USD' ) },
							} ) }
						</span>
					) }
				</InfoTip>
			</h3>
			<ul className="checkout-redesign-plan-extras__list">
				{ extras.rows.map( ( { id, price } ) => (
					<li key={ id }>
						<span>{ labels[ id ] }</span>
						<span className="checkout-redesign-plan-extras__price">
							<s>{ formatPrice( price, product.currency ) }</s>
							<span>{ formatPrice( 0, product.currency ) }</span>
						</span>
					</li>
				) ) }
			</ul>
		</div>
	);
}

/**
 * "You save" under Due today, as what the plan's extras come to. `fallback`, the
 * order's own saving, shows when there's no list to add up.
 */
export function PlanExtrasSaving( {
	product,
	fallback,
}: {
	product?: ResponseCartProduct;
	fallback: ReactNode;
} ) {
	const translate = useTranslate();
	const extras = usePlanExtras( product );
	if ( ! product || ! extras ) {
		return <>{ fallback }</>;
	}
	return (
		<p className="checkout-redesign-totals__saving is-plan-extras">
			{ translate( 'You save %(amount)s', {
				args: { amount: formatTotal( extras.total, product.currency ) },
			} ) }
		</p>
	);
}
