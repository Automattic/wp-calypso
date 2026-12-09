import { useShoppingCart } from '@automattic/shopping-cart';
import { Icon, chevronDown } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { formatTotal } from './cart-cards/prices';
import { Flash } from './flash';
import { useRenewalGroups, useRenewalsIncludeTax } from './summary-renewals';

/**
 * Wide screens: while Due today, or the first renewal, is below the window's
 * edge, a bar at the foot of the summary shows them, and takes you to them.
 * It isn't a second Pay button. A zero-height sticky anchor, last in the
 * summary, so it takes no room and leaves once the totals are in view.
 */
export function PinnedTotals() {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const groups = useRenewalGroups();
	const includesTax = useRenewalsIncludeTax();
	const barRef = useRef< HTMLButtonElement >( null );
	const [ isDueHidden, setIsDueHidden ] = useState( false );
	const [ isNextHidden, setIsNextHidden ] = useState( false );
	const next = groups[ 0 ];
	const moreDates = groups.length - 1;

	useEffect( () => {
		const bar = barRef.current;
		const summary = bar?.closest( '.checkout__summary-body' );
		if ( ! bar || ! summary ) {
			return;
		}
		let frame = 0;
		const check = () => {
			frame = 0;
			const top = window.innerHeight - bar.getBoundingClientRect().height;
			// The anchor sits at the window's edge only while the summary's end is below it.
			const isStuck =
				( bar.parentElement?.getBoundingClientRect().top ?? 0 ) >= window.innerHeight - 1;
			const isBehind = ( element: Element | null ) =>
				isStuck && !! element && element.getBoundingClientRect().bottom > top;
			setIsDueHidden( isBehind( summary.querySelector( '.checkout-redesign-totals__due' ) ) );
			setIsNextHidden( isBehind( summary.querySelector( '.checkout-redesign-renewals__row' ) ) );
		};
		const soon = () => {
			if ( ! frame ) {
				frame = window.requestAnimationFrame( check );
			}
		};
		check();
		window.addEventListener( 'scroll', soon, true );
		window.addEventListener( 'resize', soon );
		return () => {
			window.removeEventListener( 'scroll', soon, true );
			window.removeEventListener( 'resize', soon );
			window.cancelAnimationFrame( frame );
		};
	}, [ groups.length, responseCart.total_cost_integer ] );

	const isShown = isDueHidden || ( !! next && isNextHidden );
	const due = formatTotal( responseCart.total_cost_integer, responseCart.currency );
	const renewLabel =
		moreDates > 0
			? translate( 'Renewals on %(count)d dates, from %(date)s', {
					args: { count: groups.length, date: next.date },
				} )
			: next && translate( 'Renews %(date)s', { args: { date: next.date } } );
	const renewValue =
		moreDates > 0
			? translate( 'See all' )
			: next &&
				( includesTax
					? formatTotal( next.amount, responseCart.currency )
					: translate( '%(amount)s plus tax', {
							args: { amount: formatTotal( next.amount, responseCart.currency ) },
						} ) );

	return (
		<div className="checkout-redesign-pinned-totals">
			<button
				ref={ barRef }
				type="button"
				aria-hidden={ ! isShown }
				tabIndex={ isShown ? 0 : -1 }
				data-shown={ isShown || undefined }
				aria-label={ [
					translate( 'Due today' ),
					due,
					next ? `${ renewLabel }, ${ renewValue }` : '',
					moreDates > 0 ? translate( 'Show the renewals' ) : translate( 'Show the totals' ),
				]
					.filter( Boolean )
					.join( ', ' ) }
				onClick={ () => {
					const summary = barRef.current?.closest( '.checkout__summary-body' );
					const target = summary?.querySelector(
						moreDates > 0 ? '.checkout-redesign-renewals' : '.checkout-redesign-totals__due'
					);
					target?.scrollIntoView( { behavior: 'smooth', block: 'center' } );
				} }
			>
				<span className="checkout-redesign-pinned-totals__due">
					<span>{ translate( 'Due today' ) }</span>
					<span>
						<Flash value={ responseCart.total_cost_integer } strong>
							{ due }
						</Flash>
						<Icon icon={ chevronDown } size={ 16 } />
					</span>
				</span>
				{ next && (
					<span className="checkout-redesign-pinned-totals__next">
						<span>{ renewLabel }</span>
						<span data-link={ moreDates > 0 || undefined }>{ renewValue }</span>
					</span>
				) }
			</button>
		</div>
	);
}
