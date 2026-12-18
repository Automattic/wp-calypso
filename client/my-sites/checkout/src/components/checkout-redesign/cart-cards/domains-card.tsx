import { isDomainTransfer } from '@automattic/calypso-products';
import { useLocale } from '@automattic/i18n-utils';
import { LineItemExpiryDates } from '@automattic/wpcom-checkout';
import { globe } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useGetProductVariants } from 'calypso/my-sites/checkout/src/hooks/product-variants';
import { useCheckoutRedesignIdeas } from '../ideas-context';
import { InfoTip } from '../info-tip';
import { Reveal } from '../reveal';
import { useRowsWithLeaving } from '../rows-with-leaving';
import { getDomainDeal } from './domain-deal';
import { DomainSearchRow } from './domain-search-row';
import { useFreeYearNote } from './free-year-note';
import { BreakAtDots, CartCard, CartItem } from './item';
import { formatPrice, getDomainLengthDueToday } from './prices';
import { getRenewalUntil } from './renewal-line';
import { TermSelect } from './term-select';
import type { OnChangeItemVariant } from '../../item-variation-picker';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

/**
 * Every domain in the cart as a row in one card. In single-page signup it's a
 * section of the page, with a heading like the steps' and no box or tiles.
 */
export function DomainsCard( {
	products,
	onChangeSelection,
	getRemove,
	isDisabled,
	planName,
	planDomain,
	siteId,
	hasSearch,
	hasFreeFirstYear,
}: {
	planName?: string;
	/** The domain the cart's plan makes free for its first year, at any length but 100 years. */
	planDomain?: string;
	/** The site the cart is for, when there is one: the search adds to its cart. */
	siteId?: number;
	/** Whether the card ends with the domain search. */
	hasSearch: boolean;
	/** Whether the search says that the plan makes a domain's first year free. */
	hasFreeFirstYear?: boolean;
	products: ResponseCartProduct[];
	onChangeSelection?: OnChangeItemVariant;
	getRemove: ( product: ResponseCartProduct ) => ReactNode;
	isDisabled: boolean;
} ) {
	const translate = useTranslate();
	const { isSignup, isDomainSignup } = useCheckoutRedesignIdeas();
	const rows = useRowsWithLeaving( products, ( product ) => product.meta );
	// With more than one domain the plan's free year could go to, the cart
	// decides after a change which one gets it (the dearest, sales included),
	// so a length can only be priced before the free year.
	const canTakeFreeYear = ( product: ResponseCartProduct ) =>
		!! planDomain &&
		( !! product.is_domain_registration || isDomainTransfer( product ) ) &&
		! product.is_renewal &&
		! product.is_gift_purchase;
	const isFreeYearUnsettled = products.filter( canTakeFreeYear ).length > 1;

	const card = (
		// The same card with and without domains, so the search keeps its place.
		<CartCard
			className={ isSignup ? clsx( 'is-bare', rows.length === 0 && 'is-empty' ) : undefined }
		>
			{ rows.map( ( { product, isLeaving, isNew } ) => (
				// Added rows grow in and removed ones fold away.
				<Reveal key={ product.meta } show={ ! isLeaving } appear={ isNew }>
					<DomainRow
						product={ product }
						onChangeSelection={ onChangeSelection }
						remove={ getRemove( product ) }
						isDisabled={ isDisabled || isLeaving }
						planName={ planName }
						isPlanDomain={ !! planDomain && planDomain === product.meta }
						isFreeYearUnsettled={ isFreeYearUnsettled && canTakeFreeYear( product ) }
					/>
				</Reveal>
			) ) }
			{ hasSearch && (
				<DomainSearchRow
					siteId={ siteId }
					isFirst={ rows.length === 0 }
					hasFreeFirstYear={ hasFreeFirstYear }
				/>
			) }
		</CartCard>
	);
	if ( ! isSignup ) {
		return card;
	}
	return (
		<section className="checkout-redesign-cart-cards__section">
			<h2 className="checkout-redesign-cart-cards__section-title">
				{ rows.length === 0 && ! isDomainSignup
					? translate( 'Add a domain (optional)' )
					: translate( 'Your domain', 'Your domains', { count: rows.length } ) }
			</h2>
			{ card }
		</section>
	);
}

/** What a domain's row says and offers: its price, deal, renewal and registration length. */
export function useDomainRow( {
	product,
	onChangeSelection,
	isDisabled,
	planName,
	isPlanDomain,
	isFreeYearUnsettled,
}: {
	isPlanDomain: boolean;
	/** The plan's free year could end up on this domain or another one. */
	isFreeYearUnsettled: boolean;
	product: ResponseCartProduct;
	onChangeSelection?: OnChangeItemVariant;
	isDisabled: boolean;
	planName?: string;
} ) {
	const translate = useTranslate();
	const { isSignup, isDomainSignup } = useCheckoutRedesignIdeas();
	const getFreeYearNote = useFreeYearNote();
	// A 100-year domain needs the usual checkout, so domain signup doesn't offer it.
	const variants = useGetProductVariants( product ).filter(
		( { volume } ) => ! isDomainSignup || volume !== 100
	);
	const currency = product.currency;
	const price = product.item_subtotal_integer;
	const regular = product.item_original_subtotal_integer;
	const renewal = product.item_original_cost_integer;
	const locale = useLocale();
	// A gift or a renewal is bought as it is: no deal, no length to pick, and
	// a renewal says what it buys, as today's line items do.
	const isGiftOrRenewal = !! product.is_gift_purchase || !! product.is_renewal;
	const renewalUntil = getRenewalUntil( product, locale, translate );
	const deal = isGiftOrRenewal ? undefined : getDomainDeal( product );

	const isInCart = ( variant: ( typeof variants )[ number ] ) =>
		variant.productId === product.product_id && ( variant.volume ?? 1 ) === ( product.volume ?? 1 );
	// Each length with its price. When the plan's domain is the only one that
	// could take the free year, that's what it costs today; otherwise it's the
	// cart's own price for the length. A sale the cart confirms on the length in
	// the cart says so. Signup's note beside the menu says what the free year
	// takes off, so its menu gives each length's own price.
	const isPricedToday = isPlanDomain && ! isFreeYearUnsettled && ! isSignup;
	const lengthOption = ( variant: ( typeof variants )[ number ] ) => {
		const length = variant.variantLabel.noun;
		if ( deal === 'sale' && isInCart( variant ) ) {
			return translate( '%(length)s, %(price)s on sale', {
				args: { length, price: formatPrice( price, currency ) },
				comment:
					'A domain registration length in a menu at its sale price, e.g. "1 year, €2.10 on sale"',
			} );
		}
		const due = isPricedToday
			? getDomainLengthDueToday( variant, variants, true )
			: variant.priceInteger;
		return due === 0
			? translate( '%(length)s, free', {
					args: { length },
					comment: 'A domain registration length in a menu, free today, e.g. "1 year, free"',
				} )
			: translate( '%(length)s, %(price)s', {
					args: { length, price: formatPrice( due, currency ) },
					comment:
						'A domain registration length in a menu and what it costs today, e.g. "2 years, €13"',
				} );
	};
	let note: ReactNode;
	if ( deal === 'included' ) {
		note = translate( 'Included with your plan' );
	} else if ( deal === 'free-connection' ) {
		note = translate( 'Free with your plan' );
	} else if ( deal === 'free-first-year' ) {
		note = (
			<>
				{ getFreeYearNote( product ) }
				{ planName && (
					<InfoTip label={ String( translate( 'Why is this free?' ) ) }>
						{ translate( 'This domain is free for the first year with the %(plan)s plan.', {
							args: { plan: planName },
						} ) }
					</InfoTip>
				) }
			</>
		);
	} else if ( deal === 'sale' ) {
		note = translate( 'On sale for the first year' );
	}

	let line: ReactNode = null;
	if ( renewalUntil ) {
		line = (
			<>
				{ renewalUntil }
				{ /* Today's check against renewing by mistake, far from expiry. */ }
				<LineItemExpiryDates product={ product } />
			</>
		);
	} else if ( product.is_gift_purchase ) {
		line = translate( 'Gift' );
	} else if ( isDomainTransfer( product ) ) {
		line = product.extra?.premium
			? translate( 'Premium domain, transfer to WordPress.com' )
			: translate( 'Transfer to WordPress.com' );
	} else if ( renewal > 0 ) {
		const components = { price: <strong>{ formatPrice( renewal, currency ) }</strong> };
		// Premium as today's line items say it: it explains the price.
		line = product.extra?.premium
			? translate( 'Premium domain, renews at {{price/}}/year', { components } )
			: translate( 'Renews at {{price/}}/year', { components } );
	}

	return {
		was: regular > price ? formatPrice( regular, currency ) : undefined,
		price: formatPrice( price, currency ),
		line,
		note,
		/** The registration length in the cart, e.g. "One year". */
		length: variants.find( isInCart )?.variantLabel.noun,
		select: ! isGiftOrRenewal &&
			! product.extra?.hideProductVariants &&
			variants.length > 1 &&
			onChangeSelection && (
				<TermSelect
					product={ product }
					variants={ variants }
					label={ String(
						translate( 'Registration length for %(domain)s', { args: { domain: product.meta } } )
					) }
					optionLabel={ lengthOption }
					onChangeSelection={ onChangeSelection }
					isDisabled={ isDisabled }
				/>
			),
	};
}

function DomainRow( {
	remove,
	...props
}: Parameters< typeof useDomainRow >[ 0 ] & { remove: ReactNode } ) {
	const { isSignup } = useCheckoutRedesignIdeas();
	const { length: _length, ...row } = useDomainRow( props );
	return (
		<CartItem
			{ ...row }
			icon={ isSignup ? undefined : globe }
			name={ <BreakAtDots text={ props.product.meta } /> }
			remove={ remove }
		/>
	);
}
