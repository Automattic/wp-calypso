/**
 * @vitest-environment jsdom
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { termPickPendingStore } from '../../../lib/checkout-stores';
import { planWithoutDomain } from '../../../test/util';
import { PlanCard } from '../cart-cards/plan-card';
import { CheckoutRedesignIdeasContext } from '../ideas-context';
import { getCheckoutRedesignIdeas } from '../variant';

const yearly = {
	productId: planWithoutDomain.product_id,
	productSlug: planWithoutDomain.product_slug,
	termIntervalInMonths: 12,
	productBillingTermInMonths: 12,
	introductoryTerm: 'year',
	introductoryInterval: 1,
	priceInteger: 4800,
	priceBeforeDiscounts: 10800,
	volume: 1,
	variantLabel: { adjective: 'Yearly', noun: 'One year' },
};
const twoYears = {
	...yearly,
	productId: 1029,
	productSlug: 'personal-bundle-2y',
	termIntervalInMonths: 24,
	productBillingTermInMonths: 24,
	introductoryInterval: 2,
	priceInteger: 7800,
	priceBeforeDiscounts: 21600,
	variantLabel: { adjective: 'Two-yearly', noun: 'Two years' },
};

vi.mock( 'calypso/my-sites/checkout/src/hooks/product-variants', () => ( {
	useGetProductVariants: () => [ yearly, twoYears ],
} ) );

vi.mock( '../cart-cards/plan-extras', () => ( { PlanExtras: () => null } ) );

function renderCard( isDisabled: boolean, onChangeSelection = vi.fn() ) {
	const props = { product: planWithoutDomain, hasDomainInCart: false, onChangeSelection };
	const view = render( <PlanCard { ...props } isDisabled={ isDisabled } /> );
	return {
		onChangeSelection,
		setDisabled: ( value: boolean ) =>
			view.rerender( <PlanCard { ...props } isDisabled={ value } /> ),
	};
}

const checkedTerm = () =>
	( screen.getAllByRole( 'radio' ) as HTMLInputElement[] ).findIndex( ( radio ) => radio.checked );

describe( 'PlanCard term picks', () => {
	beforeEach( () => termPickPendingStore.reset() );

	it( 'shows a pick at once and holds Pay until the cart has it', async () => {
		const { onChangeSelection } = renderCard( false );
		await userEvent.click( screen.getAllByRole( 'radio' )[ 1 ] );
		expect( onChangeSelection ).toHaveBeenCalledTimes( 1 );
		expect( checkedTerm() ).toBe( 1 );
		expect( termPickPendingStore.get() ).toBe( true );
	} );

	it( 'goes back to the cart’s term when the cart turns the pick down', async () => {
		const { setDisabled } = renderCard( false );
		await userEvent.click( screen.getAllByRole( 'radio' )[ 1 ] );
		// The update runs, then settles with the cart still on one year.
		act( () => setDisabled( true ) );
		act( () => setDisabled( false ) );
		expect( checkedTerm() ).toBe( 0 );
		expect( termPickPendingStore.get() ).toBe( false );
	} );
} );

describe( 'PlanCard terms as a menu', () => {
	beforeEach( () => termPickPendingStore.reset() );

	function renderMenu() {
		const onChangeSelection = vi.fn();
		const card = ( isDisabled: boolean, product = planWithoutDomain ) => (
			<CheckoutRedesignIdeasContext.Provider
				value={ getCheckoutRedesignIdeas( 'single_page_signup' ) }
			>
				<PlanCard
					product={ product }
					hasDomainInCart={ false }
					onChangeSelection={ onChangeSelection }
					isDisabled={ isDisabled }
				/>
			</CheckoutRedesignIdeasContext.Provider>
		);
		const view = render( card( false ) );
		return {
			onChangeSelection,
			update: ( isDisabled: boolean, product = planWithoutDomain ) =>
				view.rerender( card( isDisabled, product ) ),
		};
	}
	const menu = () => screen.getByRole( 'combobox' ) as HTMLSelectElement;
	const shownTerm = () => menu().selectedOptions[ 0 ].textContent;

	it( 'replaces the radios, with each term’s price by the month', () => {
		renderMenu();
		expect( screen.queryByRole( 'radio' ) ).not.toBeInTheDocument();
		expect( [ ...menu().options ].map( ( option ) => option.textContent ) ).toEqual( [
			expect.stringMatching( /^One year, .*4\/mo$/ ),
			expect.stringMatching( /^Two years, .*3\.25\/mo$/ ),
		] );
	} );

	it( 'shows a pick and its saving at once, and holds Pay until the cart has it', async () => {
		const { onChangeSelection, update } = renderMenu();
		expect( screen.queryByText( /^Save \d+%$/ ) ).not.toBeInTheDocument();
		await userEvent.selectOptions( menu(), menu().options[ 1 ] );
		expect( onChangeSelection ).toHaveBeenCalledWith(
			planWithoutDomain.uuid,
			twoYears.productSlug,
			twoYears.productId,
			1
		);
		expect( shownTerm() ).toContain( 'Two years' );
		expect( screen.getByText( 'Save 50%' ) ).toBeInTheDocument();
		expect( termPickPendingStore.get() ).toBe( true );
		update( true );
		update( false, {
			...planWithoutDomain,
			product_id: twoYears.productId,
			product_slug: twoYears.productSlug,
		} );
		expect( shownTerm() ).toContain( 'Two years' );
		expect( termPickPendingStore.get() ).toBe( false );
	} );

	it( 'goes back to the cart’s term when the cart turns the pick down', async () => {
		const { update } = renderMenu();
		await userEvent.selectOptions( menu(), menu().options[ 1 ] );
		update( true );
		update( false );
		expect( shownTerm() ).toContain( 'One year' );
		expect( termPickPendingStore.get() ).toBe( false );
	} );
} );

describe( 'PlanCard price', () => {
	it( 'shows what the term costs today, so the cards add up to the subtotal', () => {
		const product = {
			...planWithoutDomain,
			currency: 'USD',
			item_subtotal_integer: 4800,
			item_original_cost_integer: 10800,
		};
		render( <PlanCard product={ product } hasDomainInCart={ false } isDisabled={ false } /> );
		const price = document.querySelector( '.checkout-redesign-cart-cards__item-price' );
		expect( price?.textContent ).toBe( '$108$48' );
		expect( price?.querySelector( 's' )?.textContent ).toBe( '$108' );
		expect( price?.textContent ).not.toContain( '/mo' );
	} );
} );
