import type { ResponseCartProduct } from '@automattic/shopping-cart';

export type DomainDeal = 'included' | 'free-connection' | 'free-first-year' | 'sale';

/**
 * What a domain's price owes to, worded as today's line items: the 100-Year
 * plan's domain, a free connection, the plan's own domain (`is_bundled`,
 * free for its first year however many years it's registered for), or a
 * first-year sale.
 */
export function getDomainDeal( product: ResponseCartProduct ): DomainDeal | undefined {
	const price = product.item_subtotal_integer;
	const regular = product.item_original_subtotal_integer;
	if ( product.is_included_for_100yearplan ) {
		return 'included';
	}
	if ( product.product_slug === 'domain_map' && price === 0 ) {
		return 'free-connection';
	}
	if ( ( product.is_bundled || price === 0 ) && price < regular ) {
		return 'free-first-year';
	}
	if ( price < regular ) {
		return 'sale';
	}
	return undefined;
}
