import FormSelect from 'calypso/components/forms/form-select';
import type { OnChangeItemVariant, WPCOMProductVariant } from '../../item-variation-picker';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ChangeEvent, ReactNode } from 'react';

const variantKey = ( productId: number, volume?: number ) => `${ productId }:${ volume ?? 1 }`;

/**
 * An item's terms as a native menu, each with what it costs: picking one
 * replaces the item with that term, as today's term picker does.
 */
export function TermSelect( {
	product,
	variants,
	label,
	optionLabel,
	onChangeSelection,
	isDisabled,
	selected,
}: {
	product: ResponseCartProduct;
	variants: WPCOMProductVariant[];
	label: string;
	optionLabel: ( variant: WPCOMProductVariant ) => ReactNode;
	onChangeSelection: OnChangeItemVariant;
	isDisabled: boolean;
	/** The term to show as chosen, when it isn't the cart's yet. */
	selected?: WPCOMProductVariant;
} ) {
	return (
		<FormSelect
			className="checkout-redesign-cart-cards__select"
			aria-label={ label }
			disabled={ isDisabled }
			value={
				selected
					? variantKey( selected.productId, selected.volume )
					: variantKey( product.product_id, product.volume )
			}
			onChange={ ( event: ChangeEvent< HTMLSelectElement > ) => {
				const variant = variants.find(
					( option ) => variantKey( option.productId, option.volume ) === event.currentTarget.value
				);
				if ( variant ) {
					onChangeSelection( product.uuid, variant.productSlug, variant.productId, variant.volume );
				}
			} }
		>
			{ variants.map( ( variant ) => (
				<option
					key={ variantKey( variant.productId, variant.volume ) }
					value={ variantKey( variant.productId, variant.volume ) }
				>
					{ optionLabel( variant ) }
				</option>
			) ) }
		</FormSelect>
	);
}
