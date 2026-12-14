import { is100Year, isDomainProduct } from '@automattic/calypso-products';
import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { formatTotal } from './cart-cards/prices';
import { Flash } from './flash';
import { useFormTaxLocation } from './use-form-tax-location';
import { getCartRenewalCost, useRenewalCost } from './use-renewal-cost';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

// Listing each item under its date adds up to this many lines at most;
// past it, each date says what it includes and a toggle lists them.
const MAX_LINES = 3;

interface Renewal {
	name: string;
	isDomain: boolean;
	date: Date;
	months: number;
	amount: number;
}

/**
 * When each item next renews and at what, from the cart: the end of what's
 * bought today (its term, times its years for a domain), at its price before
 * any first-term discount, with its tax rate added when `withTax` is set.
 */
export function getRenewals(
	products: ResponseCartProduct[],
	today = new Date(),
	withTax = false,
	getCost = getCartRenewalCost
): Renewal[] {
	return products.flatMap( ( product ) => {
		const cost = getCost( product );
		const months = product.months_per_bill_period;
		if (
			! months ||
			cost <= 0 ||
			product.is_one_time_purchase ||
			product.is_gift_purchase ||
			is100Year( product )
		) {
			return [];
		}
		// A renewal with auto-renew off won't be charged again: no promise of it.
		if ( product.is_renewal && ! product.is_renewal_and_will_auto_renew ) {
			return [];
		}
		// A renewal runs on from the subscription's own end date (or its
		// current one plus this term), not from today.
		const runsUntil = product.subscription_post_purchase_expiry_date;
		const currentExpiry = product.is_renewal ? product.subscription_current_expiry_date : undefined;
		const firstTermMonths = months * Math.max( product.volume || 1, 1 );
		let date: Date;
		if ( runsUntil ) {
			date = new Date( runsUntil );
		} else {
			date = currentExpiry ? new Date( currentExpiry ) : new Date( today );
			date.setMonth( date.getMonth() + firstTermMonths );
		}
		return [
			{
				name: isDomainProduct( product ) ? product.meta : product.product_name,
				isDomain: isDomainProduct( product ),
				date,
				months,
				amount: withTax ? Math.round( cost * ( 1 + ( product.item_tax_rate ?? 0 ) ) ) : cost,
			},
		];
	} );
}

export interface RenewalGroup {
	date: string;
	months?: number;
	amount: number;
	renewals: Renewal[];
}

/**
 * Whether renewals can be shown with tax: the cart's tax comes from the
 * complete address in the form, and gives each item its rate.
 */
export function useRenewalsIncludeTax(): boolean {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const { isCurrent } = useFormTaxLocation();
	return (
		isCurrent &&
		responseCart.products.every( ( product ) => typeof product.item_tax_rate === 'number' )
	);
}

/**
 * The cart's renewals grouped by the date they fall on, soonest first, each
 * with its total and how often it repeats when that's the same for all.
 */

export function useRenewalGroups(): RenewalGroup[] {
	const locale = useLocale();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const withTax = useRenewalsIncludeTax();
	const getCost = useRenewalCost();
	const formatDate = ( date: Date ) =>
		new Intl.DateTimeFormat( locale, { month: 'short', day: 'numeric', year: 'numeric' } ).format(
			date
		);
	const groups: ( RenewalGroup & { time: number } )[] = [];
	for ( const renewal of getRenewals( responseCart.products, undefined, withTax, getCost ) ) {
		const date = formatDate( renewal.date );
		const group = groups.find( ( item ) => item.date === date );
		if ( group ) {
			group.renewals.push( renewal );
			group.amount += renewal.amount;
			if ( group.months !== renewal.months ) {
				group.months = undefined;
			}
		} else {
			groups.push( {
				date,
				time: renewal.date.getTime(),
				months: renewal.months,
				amount: renewal.amount,
				renewals: [ renewal ],
			} );
		}
	}
	return groups.sort( ( a, b ) => a.time - b.time );
}

/**
 * Renewals: every charge after today, grouped by date, each with how often it
 * repeats, its total and what renews then, with tax once the address is in.
 */
export function SummaryRenewals() {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const [ isOpen, setIsOpen ] = useState( false );
	const groups = useRenewalGroups();
	const includesTax = useRenewalsIncludeTax();
	if ( ! groups.length ) {
		return null;
	}

	const cadence = ( date: string, months?: number ) => {
		if ( months === 1 ) {
			return translate( '%(date)s, then every month', { args: { date } } );
		}
		if ( months === 12 ) {
			return translate( '%(date)s, then every year', { args: { date } } );
		}
		if ( months && months % 12 === 0 ) {
			return translate( '%(date)s, then every %(years)d years', {
				args: { date, years: months / 12 },
			} );
		}
		return date;
	};

	const isShort =
		groups.reduce(
			( lines, group ) => lines + ( group.renewals.length > 1 ? group.renewals.length : 0 ),
			0
		) <= MAX_LINES;
	const isItemised = isShort || isOpen;
	const hasToggle = groups.length > MAX_LINES || ! isShort;
	const shownGroups = isOpen ? groups : groups.slice( 0, MAX_LINES );

	const getToggleLabel = () => {
		if ( ! isShort ) {
			return isOpen ? translate( 'Hide breakdown' ) : translate( 'Show breakdown' );
		}
		return isOpen
			? translate( 'Show less' )
			: translate( 'Show all (%(count)d)', { args: { count: groups.length } } );
	};

	const getIncludes = ( items: Renewal[] ) => {
		if ( items.every( ( item ) => item.isDomain ) ) {
			return translate( 'Includes %(count)d domains', { args: { count: items.length } } );
		}
		const [ first, ...rest ] = items;
		let other;
		if ( rest.length === 1 ) {
			other = rest[ 0 ].name;
		} else if ( rest.every( ( item ) => item.isDomain ) ) {
			other = translate( '%(count)d domains', { args: { count: rest.length } } );
		} else {
			other = translate( '%(count)d more', { args: { count: rest.length } } );
		}
		return translate( 'Includes %(first)s and %(other)s', {
			args: { first: first.name, other: String( other ) },
		} );
	};

	return (
		<section
			className="checkout-redesign-renewals"
			aria-label={ String( translate( 'Renewals' ) ) }
		>
			<div className="checkout-redesign-renewals__head">
				<h3>{ translate( 'Renewals' ) }</h3>
				{ hasToggle && (
					<button type="button" aria-expanded={ isOpen } onClick={ () => setIsOpen( ! isOpen ) }>
						{ getToggleLabel() }
					</button>
				) }
			</div>
			<ul>
				{ shownGroups.map( ( group ) => (
					<li key={ group.date }>
						<div className="checkout-redesign-renewals__row">
							<span>{ cadence( group.date, group.months ) }</span>
							<span>
								<RenewalTotal amount={ group.amount } currency={ responseCart.currency } />
							</span>
						</div>
						{ ! isItemised && group.renewals.length > 1 && (
							<div className="checkout-redesign-renewals__row checkout-redesign-renewals__item">
								<span>{ getIncludes( sortRenewals( group.renewals ) ) }</span>
							</div>
						) }
						{ ( isItemised || group.renewals.length === 1 ) &&
							sortRenewals( group.renewals ).map( ( renewal ) => (
								<div
									key={ renewal.name }
									className="checkout-redesign-renewals__row checkout-redesign-renewals__item"
								>
									<span>{ renewal.name }</span>
									{ group.renewals.length > 1 && (
										<span>{ formatTotal( renewal.amount, responseCart.currency ) }</span>
									) }
								</div>
							) ) }
					</li>
				) ) }
			</ul>
			<p>
				{ includesTax
					? translate( 'Amounts include tax. Cancel anytime.' )
					: translate( 'Amounts are before tax. Cancel anytime.' ) }
			</p>
		</section>
	);
}

function RenewalTotal( { amount, currency }: { amount: number; currency: string } ) {
	return <Flash value={ amount }>{ formatTotal( amount, currency ) }</Flash>;
}

/** The plan first, then the rest by amount, highest first. */
function sortRenewals( renewals: Renewal[] ) {
	return [ ...renewals ].sort(
		( a, b ) => Number( a.isDomain ) - Number( b.isDomain ) || b.amount - a.amount
	);
}
