/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import { DomainSearchRow } from '../cart-cards/domain-search-row';
import { CheckoutRedesignIdeasContext } from '../ideas-context';
import { getCheckoutRedesignIdeas } from '../variant';
import type { CheckoutRedesignVariant } from '../variant';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

type SearchEvents = {
	beforeAddDomainToCart: ( product: MinimalRequestCartProduct ) => MinimalRequestCartProduct;
};

let events: SearchEvents;

vi.mock( 'calypso/components/domains/wpcom-domain-search', () => ( {
	WPCOMDomainSearchInline: ( props: { events: SearchEvents } ) => {
		events = props.events;
		return null;
	},
} ) );
vi.mock( 'calypso/components/domains/wpcom-domain-search/use-query-handler', () => ( {
	useQueryHandler: () => ( { query: '', setQuery: () => {}, clearQuery: () => {} } ),
} ) );

const domain = {
	product_slug: 'domain_reg',
	meta: 'example.com',
	extra: { privacy: true, flow_name: 'checkout' },
};

function addDomainIn( variant: CheckoutRedesignVariant, siteId?: number ) {
	render(
		<CheckoutRedesignIdeasContext.Provider value={ getCheckoutRedesignIdeas( variant ) }>
			<DomainSearchRow siteId={ siteId } />
		</CheckoutRedesignIdeasContext.Provider>
	);
	return events.beforeAddDomainToCart( domain );
}

describe( 'a domain added from the checkout search', () => {
	it( 'keeps the length the search priced in single-page signup', () => {
		expect( addDomainIn( 'single_page_signup' ) ).toEqual( {
			...domain,
			// Part of the signed-out purchase.
			extra: {
				...domain.extra,
				sitelessCheckoutType: 'unified',
				isUnifiedSitelessCheckout: true,
			},
		} );
	} );

	it( 'isn’t marked for a new site when the buyer has one', () => {
		expect( addDomainIn( 'single_page_signup', 123 ) ).toEqual( domain );
	} );

	it.each( [ 'single_page_signup_domains', 'faster_to_pay', 'price_clarity' ] as const )(
		'is left as it is in %s',
		( variant ) => {
			expect( addDomainIn( variant ) ).toEqual( domain );
		}
	);
} );
