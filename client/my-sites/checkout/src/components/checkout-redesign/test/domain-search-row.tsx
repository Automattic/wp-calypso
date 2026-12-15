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

function addDomainIn( variant: CheckoutRedesignVariant, planMonths?: number | string ) {
	render(
		<CheckoutRedesignIdeasContext.Provider value={ getCheckoutRedesignIdeas( variant ) }>
			<DomainSearchRow planMonths={ planMonths } />
		</CheckoutRedesignIdeasContext.Provider>
	);
	return events.beforeAddDomainToCart( domain );
}

describe( 'a domain added from the checkout search', () => {
	it.each( [
		[ undefined, 2 ],
		[ 1, 2 ],
		[ 12, 2 ],
		[ '36', 3 ],
		[ 24, 2 ],
		[ 36, 3 ],
	] )( 'with a %s-month plan is for %s years in single-page signup', ( planMonths, years ) => {
		expect( addDomainIn( 'single_page_signup', planMonths ) ).toEqual( {
			...domain,
			volume: years,
			// Part of the signed-out purchase.
			extra: {
				...domain.extra,
				sitelessCheckoutType: 'unified',
				isUnifiedSitelessCheckout: true,
			},
		} );
	} );

	it.each( [ 'faster_to_pay', 'price_clarity' ] as const )(
		'is left as it is in %s',
		( variant ) => {
			expect( addDomainIn( variant, 36 ) ).toEqual( domain );
		}
	);
} );
