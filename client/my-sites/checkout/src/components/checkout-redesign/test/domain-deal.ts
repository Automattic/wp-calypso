import { domainProduct } from '../../../test/util';
import { getDomainDeal } from '../cart-cards/domain-deal';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

const domain = ( overrides: Partial< ResponseCartProduct > ): ResponseCartProduct => ( {
	...domainProduct,
	item_original_subtotal_integer: 1300,
	item_subtotal_integer: 1300,
	...overrides,
} );

describe( 'getDomainDeal', () => {
	it( 'calls the plan’s domain free for its first year, however many years it’s registered for', () => {
		expect( getDomainDeal( domain( { is_bundled: true, item_subtotal_integer: 0 } ) ) ).toBe(
			'free-first-year'
		);
		expect(
			getDomainDeal(
				domain( {
					is_bundled: true,
					item_original_subtotal_integer: 2600,
					item_subtotal_integer: 1300,
				} )
			)
		).toBe( 'free-first-year' );
	} );

	it( 'calls any other first-year discount a sale', () => {
		expect( getDomainDeal( domain( { item_subtotal_integer: 300 } ) ) ).toBe( 'sale' );
	} );

	it( 'names the 100-Year plan’s domain and a free connection as today’s line items do', () => {
		expect( getDomainDeal( domain( { is_included_for_100yearplan: true } ) ) ).toBe( 'included' );
		expect(
			getDomainDeal( domain( { product_slug: 'domain_map', item_subtotal_integer: 0 } ) )
		).toBe( 'free-connection' );
	} );

	it( 'has nothing to say about a domain at its regular price', () => {
		expect( getDomainDeal( domain( {} ) ) ).toBeUndefined();
	} );
} );
