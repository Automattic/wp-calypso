import { isDomainTransfer } from '@automattic/calypso-products';
import { useLocale } from '@automattic/i18n-utils';
import { LineItemExpiryDates } from '@automattic/wpcom-checkout';
import { globe } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import FormSelect from 'calypso/components/forms/form-select';
import { useGetProductVariants } from 'calypso/my-sites/checkout/src/hooks/product-variants';
import { InfoTip } from '../info-tip';
import { Reveal } from '../reveal';
import { useRowsWithLeaving } from '../rows-with-leaving';
import { getDomainDeal } from './domain-deal';
import { DomainSearchRow } from './domain-search-row';
import { BreakAtDots, CartCard, CartItem } from './item';
import { formatPrice, getDomainLengthDueToday } from './prices';
import { getRenewalUntil } from './renewal-line';
import type { OnChangeItemVariant } from '../../item-variation-picker';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ChangeEvent, ReactNode } from 'react';

/** Every domain in the cart as a row in one card. */
export function DomainsCard( {
	products,
	onChangeSelection,
	getRemove,
	isDisabled,
	planName,
	planDomain,
	siteId,
}: {
	planName?: string;
	/** The domain the cart's plan makes free for its first year, at any length but 100 years. */
	planDomain?: string;
	/** The site the cart is for, when there is one: the search adds to its cart. */
	siteId?: number;
	products: ResponseCartProduct[];
	onChangeSelection?: OnChangeItemVariant;
	getRemove: ( product: ResponseCartProduct ) => ReactNode;
	isDisabled: boolean;
} ) {
	const rows = useRowsWithLeaving( products, ( product ) => product.meta );

	return (
		<CartCard>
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
					/>
				</Reveal>
			) ) }
			{ siteId && <DomainSearchRow siteId={ siteId } isFirst={ rows.length === 0 } /> }
		</CartCard>
	);
}

function DomainRow( {
	product,
	onChangeSelection,
	remove,
	isDisabled,
	planName,
	isPlanDomain,
}: {
	isPlanDomain: boolean;
	product: ResponseCartProduct;
	onChangeSelection?: OnChangeItemVariant;
	remove: ReactNode;
	isDisabled: boolean;
	planName?: string;
} ) {
	const translate = useTranslate();
	const variants = useGetProductVariants( product );
	const currency = product.currency;
	const price = product.item_subtotal_integer;
	const regular = product.item_original_subtotal_integer;
	const renewal = product.item_original_cost_integer;
	const variantKey = ( productId: number, volume?: number ) => `${ productId }:${ volume ?? 1 }`;
	const lengthOption = ( variant: ( typeof variants )[ number ] ) => {
		const due = getDomainLengthDueToday( variant, variants, isPlanDomain );
		return due === 0
			? translate( '%(length)s, free', {
					args: { length: variant.variantLabel.noun },
					comment: 'A domain registration length in a menu, free today, e.g. "1 year, free"',
				} )
			: translate( '%(length)s, %(price)s', {
					args: { length: variant.variantLabel.noun, price: formatPrice( due, currency ) },
					comment:
						'A domain registration length in a menu and what it costs today, e.g. "2 years, €13"',
				} );
	};

	const locale = useLocale();
	// A gift or a renewal is bought as it is: no deal, no length to pick, and
	// a renewal says what it buys, as today's line items do.
	const isGiftOrRenewal = !! product.is_gift_purchase || !! product.is_renewal;
	const renewalUntil = getRenewalUntil( product, locale, translate );
	const deal = isGiftOrRenewal ? undefined : getDomainDeal( product );
	let note: ReactNode;
	if ( deal === 'included' ) {
		note = translate( 'Included with your plan' );
	} else if ( deal === 'free-connection' ) {
		note = translate( 'Free with your plan' );
	} else if ( deal === 'free-first-year' ) {
		note = (
			<>
				{ translate( 'Free for the first year' ) }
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
		line = translate( 'Transfer to WordPress.com' );
	} else if ( renewal > 0 ) {
		line = translate( 'Renews at {{price/}}/year', {
			components: { price: <strong>{ formatPrice( renewal, currency ) }</strong> },
		} );
	}

	return (
		<CartItem
			icon={ globe }
			name={ <BreakAtDots text={ product.meta } /> }
			was={ regular > price ? formatPrice( regular, currency ) : undefined }
			price={ formatPrice( price, currency ) }
			line={ line }
			remove={ remove }
			note={ note }
			select={
				! isGiftOrRenewal &&
				variants.length > 1 &&
				onChangeSelection && (
					<FormSelect
						className="checkout-redesign-cart-cards__select"
						aria-label={ String(
							translate( 'Registration length for %(domain)s', { args: { domain: product.meta } } )
						) }
						disabled={ isDisabled }
						value={ variantKey( product.product_id, product.volume ) }
						onChange={ ( event: ChangeEvent< HTMLSelectElement > ) => {
							const variant = variants.find(
								( option ) =>
									variantKey( option.productId, option.volume ) === event.currentTarget.value
							);
							if ( variant ) {
								onChangeSelection(
									product.uuid,
									variant.productSlug,
									variant.productId,
									variant.volume
								);
							}
						} }
					>
						{ variants.map( ( variant ) => (
							<option
								key={ variantKey( variant.productId, variant.volume ) }
								value={ variantKey( variant.productId, variant.volume ) }
							>
								{ lengthOption( variant ) }
							</option>
						) ) }
					</FormSelect>
				)
			}
		/>
	);
}
