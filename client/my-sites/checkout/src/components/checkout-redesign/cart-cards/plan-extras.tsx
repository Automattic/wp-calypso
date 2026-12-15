import { productsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { InfoTip } from '../info-tip';
import { getSignupPlan } from '../signup-plans';
import { formatPrice, formatTotal } from './prices';
import type { Product } from '@automattic/api-core';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

const SOLD_AS = {
	security: 'jetpack_scan',
	spam: 'jetpack_anti_spam',
	backups: 'jetpack_backup_t1_yearly',
	stats: 'jetpack_stats_yearly',
};
type SoldExtraId = keyof typeof SOLD_AS;
type PlanExtraId = SoldExtraId | 'support';

export function getPlanExtras( planSlug: string ): PlanExtraId[] {
	switch ( getSignupPlan( planSlug )?.plan ) {
		case 'business':
		case 'ecommerce':
			return [ 'security', 'spam', 'backups', 'stats', 'support' ];
		case 'premium':
			return [ 'security', 'spam', 'stats', 'support' ];
		case 'personal':
			return [ 'security', 'spam' ];
		default:
			return [];
	}
}

/**
 * What an extra costs for a year on Jetpack.com. Null when the price is missing
 * or in another currency than the cart's.
 */
export function getYearlyPrice(
	extra: SoldExtraId,
	currency: string,
	products: Record< string, Product >
): number | null {
	const product = products[ SOLD_AS[ extra ] ];
	return product?.cost_smallest_unit && product.currency_code === currency
		? product.cost_smallest_unit
		: null;
}

/**
 * The plan's extras with what each costs on Jetpack.com over the plan's term, at
 * the yearly price, and what they come to. Null until every
 * price is there. Premium support isn't sold on its own, so it has no price.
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
	const rows: { id: PlanExtraId; price: number | null }[] = [];
	let total = 0;
	for ( const id of extras ) {
		if ( id === 'support' ) {
			rows.push( { id, price: null } );
			continue;
		}
		const yearlyPrice = getYearlyPrice( id, product.currency, products );
		if ( yearlyPrice === null ) {
			return null;
		}
		const price = Math.round( ( yearlyPrice * months ) / 12 );
		rows.push( { id, price } );
		total += price;
	}
	return { rows, months, total };
}

/**
 * Single-page signup's list of what the plan includes, under its term: each
 * extra with Jetpack.com's price for it crossed out, or "Included" without one.
 * What they come to is the totals' "You save" (`PlanExtrasSaving`).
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
		support: translate( 'Premium support' ),
	};

	return (
		<div className="checkout-redesign-plan-extras">
			<h3 className="checkout-redesign-plan-extras__title">
				{ translate( 'Included with your plan' ) }
				<InfoTip label={ String( translate( 'About these prices' ) ) }>
					{ translate(
						'What Jetpack.com charges for each of these on its own, billed yearly, over the length of your plan.'
					) }
				</InfoTip>
			</h3>
			<ul className="checkout-redesign-plan-extras__list">
				{ extras.rows.map( ( { id, price } ) => (
					<li key={ id }>
						<span>{ labels[ id ] }</span>
						<span className="checkout-redesign-plan-extras__price">
							{ price === null ? (
								translate( 'Included' )
							) : (
								<>
									<s>
										<ExtraPrice
											price={ formatPrice( price, product.currency ) }
											months={ extras.months }
										/>
									</s>
									<span>{ formatPrice( 0, product.currency ) }</span>
								</>
							) }
						</span>
					</li>
				) ) }
			</ul>
		</div>
	);
}

/** "$9.95/mo" or "$119.40/yr"; over more years, what they come to: "$238.80". */
function ExtraPrice( { price, months }: { price: string; months: number } ) {
	const translate = useTranslate();
	if ( months < 12 ) {
		return (
			<>
				{ translate( '%(price)s/mo', {
					args: { price },
					comment: 'A price per month, e.g. "$9.95/mo"',
				} ) }
			</>
		);
	}
	if ( months === 12 ) {
		return (
			<>
				{ translate( '%(price)s/yr', {
					args: { price },
					comment: 'A price per year, e.g. "$119.40/yr"',
				} ) }
			</>
		);
	}
	return <>{ price }</>;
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
