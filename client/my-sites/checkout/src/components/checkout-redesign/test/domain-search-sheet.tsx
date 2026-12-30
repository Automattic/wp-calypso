/**
 * @vitest-environment jsdom
 */
import { useShoppingCart } from '@automattic/shopping-cart';
import { fireEvent, render, screen } from '@testing-library/react';
import { useViewportMatch } from '@wordpress/compose';
import { vi } from 'vitest';
import { DomainSearchRow } from '../cart-cards/domain-search-row';
import { CheckoutRedesignIdeasContext } from '../ideas-context';
import { getCheckoutRedesignIdeas } from '../variant';

vi.mock( '@automattic/shopping-cart', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/shopping-cart' ) >() ),
	useShoppingCart: vi.fn(),
} ) );
vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useViewportMatch: vi.fn(),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	useCheckoutCartKey: () => 'no-user',
} ) );
vi.mock( 'calypso/components/domains/wpcom-domain-search', () => ( {
	WPCOMDomainSearchInline: () => <p>The search</p>,
} ) );
vi.mock( 'calypso/components/domains/wpcom-domain-search/use-query-handler', () => ( {
	useQueryHandler: () => ( { query: '', setQuery: () => {}, clearQuery: () => {} } ),
} ) );

const ideas = getCheckoutRedesignIdeas( 'single_page_signup' );

const withCart = ( ...metas: string[] ) => {
	vi.mocked( useShoppingCart ).mockReturnValue( {
		responseCart: { products: metas.map( ( meta ) => ( { meta } ) ) },
	} as ReturnType< typeof useShoppingCart > );
	return (
		<CheckoutRedesignIdeasContext.Provider value={ ideas }>
			<DomainSearchRow />
		</CheckoutRedesignIdeasContext.Provider>
	);
};

const openSheetWith = ( ...metas: string[] ) => {
	const view = render( withCart( ...metas ) );
	fireEvent.click( screen.getByRole( 'button', { name: 'Search for another domain' } ) );
	expect( screen.getByText( 'The search' ) ).toBeVisible();
	return view;
};

describe( 'the domain search sheet on a phone', () => {
	beforeEach( () => {
		vi.mocked( useViewportMatch ).mockReturnValue( true );
		// jsdom has no modal dialogs.
		HTMLDialogElement.prototype.showModal = function () {
			this.open = true;
		};
		HTMLDialogElement.prototype.close = function () {
			this.open = false;
		};
	} );

	it.each( [
		[ 'is added', [ '', 'one.com', 'two.com' ] ],
		[ 'takes another’s place', [ '', 'two.com' ] ],
	] )( 'closes when a domain %s', ( _, metas ) => {
		const { rerender } = openSheetWith( '', 'one.com' );
		rerender( withCart( ...metas ) );
		expect( screen.queryByText( 'The search' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'loses a domain', [ '', 'one.com' ] ],
		[ 'changes order', [ 'two.com', '', 'one.com' ] ],
	] )( 'stays open when the cart only %s', ( _, metas ) => {
		const { rerender } = openSheetWith( '', 'one.com', 'two.com' );
		rerender( withCart( ...metas ) );
		expect( screen.getByText( 'The search' ) ).toBeVisible();
	} );
} );
