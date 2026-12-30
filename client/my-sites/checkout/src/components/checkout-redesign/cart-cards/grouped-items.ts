import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { GroupedCartLineItem } from '@automattic/wpcom-checkout';

/** Keeps an item's row through changes: a domain is its name, a plan keeps its row when its term changes. */
export function getItemKey( item: GroupedCartLineItem ) {
	return item.type === 'bundle' ? item.groupId : item.product.meta || item.product.product_name;
}

/** An amount of a domain bundle: its domains' amounts together. */
export function sumOf(
	products: ResponseCartProduct[],
	getAmount: ( product: ResponseCartProduct ) => number
) {
	return products.reduce( ( total, product ) => total + getAmount( product ), 0 );
}
