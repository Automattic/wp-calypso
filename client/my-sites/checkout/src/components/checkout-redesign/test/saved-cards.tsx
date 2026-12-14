/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider } from '@automattic/composite-checkout';
import { getEmptyResponseCart } from '@automattic/shopping-cart';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { vi } from 'vitest';
import { CheckoutHostProvider } from '../../../hooks/use-checkout-host';
import { useStoredPaymentMethods } from '../../../hooks/use-stored-payment-methods';
import { PaymentTabs } from '../payment-tabs';
import type { PaymentMethod } from '@automattic/composite-checkout';

const API = 'https://public-api.wordpress.com';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../../../lib/analytics', () => ( { logStashEvent: vi.fn() } ) );
vi.mock( '@automattic/shopping-cart', async () => ( {
	...( await vi.importActual< object >( '@automattic/shopping-cart' ) ),
	useShoppingCart: () => ( { responseCart: getEmptyResponseCart() } ),
} ) );

const storedCard = ( id: string, brand: string, last4: string ) => ( {
	stored_details_id: id,
	name: 'Test Person',
	card_type: brand,
	card_last_4: last4,
	card_expiry_month: '12',
	card_expiry_year: '2031',
	expiry: '2031-12-31',
	payment_partner: 'stripe',
	tax_location: { country_code: 'US', postal_code: '10001' },
} );

const method = ( id: string, label: string ): PaymentMethod => ( {
	id,
	paymentProcessorId: id,
	label,
	submitButton: <button>Pay</button>,
	inactiveContent: label,
	getAriaLabel: () => label,
} );

const showNotice = vi.fn();
// Checkout waits for the stored cards before it picks a way to pay.
let wasLoaded = false;

/** The payment step with the stored cards the account has, as checkout builds it. */
function PaymentStep( { hasSavedInList }: { hasSavedInList: boolean } ) {
	const { paymentMethods: stored } = useStoredPaymentMethods();
	if ( ! stored.length && ! wasLoaded ) {
		return null;
	}
	wasLoaded = true;
	const saved = stored.map( ( card ) =>
		method( `existingCard-${ card.stored_details_id }`, `Saved ${ card.stored_details_id }` )
	);
	return (
		<CheckoutProvider
			paymentMethods={ [ ...saved, method( 'card', 'Card' ), method( 'paypal-js', 'PayPal' ) ] }
			paymentProcessors={ {} }
			selectFirstAvailablePaymentMethod
		>
			<PaymentTabs isList hasSavedInList={ hasSavedInList } />
		</CheckoutProvider>
	);
}
function App( { hasSavedInList }: { hasSavedInList: boolean } ) {
	const [ client ] = useState(
		() => new QueryClient( { defaultOptions: { queries: { retry: false } } } )
	);
	return (
		<QueryClientProvider client={ client }>
			<CheckoutHostProvider
				cartKey="no-site"
				siteId={ null }
				user={ null }
				sitelessCheckoutType={ undefined }
				isGiftPurchase={ false }
				isAgencyPurchase={ false }
				getCheckoutUrl={ () => '' }
				pendingPageOrigin={ null }
				signupFlow={ null }
				onLeave={ () => {} }
				logOut={ () => {} }
				onQuantityChange={ () => {} }
				notices={ { showNotice, removeNotice: () => {} } }
			>
				<PaymentStep hasSavedInList={ hasSavedInList } />
			</CheckoutHostProvider>
		</QueryClientProvider>
	);
}

async function renderStep( { hasSavedInList = true, purchases = [] as object[] } = {} ) {
	nock( API )
		.get( /\/rest\/v1\.2\/me\/payment-methods/ )
		.reply( 200, [
			storedCard( '111', 'mastercard', '0426' ),
			storedCard( '222', 'visa', '4242' ),
		] );
	nock( API )
		.persist()
		.get( /\/me\/payment-methods\/\d+\/tax-location/ )
		.reply( 200, { is_tax_info_set: true, tax_country_code: 'US', tax_postal_code: '10001' } );
	nock( API )
		.get( /\/upgrades/ )
		.reply( 200, purchases );
	render( <App hasSavedInList={ hasSavedInList } /> );
	await screen.findByText( 'Mastercard ending in 0426' );
}

const radios = () =>
	( screen.getAllByRole( 'radio' ) as HTMLInputElement[] ).map(
		( radio ) => `${ radio.checked ? '*' : '' }${ radio.getAttribute( 'aria-label' ) }`
	);

/** Opens the Mastercard's Remove dialog. */
async function askToRemove() {
	await userEvent.click(
		screen.getByRole( 'button', { name: 'Remove Mastercard ending in 0426' } )
	);
	return screen.getByRole( 'dialog' );
}

describe( 'Saved cards in the one payment list', () => {
	beforeEach( () => {
		nock.cleanAll();
		showNotice.mockClear();
		wasLoaded = false;
	} );

	it( 'lists every way to pay with one radio chosen', async () => {
		await renderStep();
		expect( radios() ).toEqual( [ '*Saved 111', 'Saved 222', 'Card', 'PayPal' ] );
		await userEvent.click( screen.getByText( 'New card' ) );
		expect( radios() ).toEqual( [ 'Saved 111', 'Saved 222', '*Card', 'PayPal' ] );
	} );

	it( 'keeps the boxes above the list, with no Remove, in the experiment’s arms', async () => {
		await renderStep( { hasSavedInList: false } );
		expect( document.querySelectorAll( '.checkout-redesign-payment-tabs__saved' ) ).toHaveLength(
			2
		);
		expect( screen.queryByRole( 'button', { name: /^Remove/ } ) ).not.toBeInTheDocument();
	} );

	it( 'says which subscriptions stop renewing, and keeps the card on Cancel', async () => {
		await renderStep( {
			purchases: [
				{ ID: 1, stored_details_id: '111', might_still_auto_renew: true },
				{ ID: 2, stored_details_id: '111', might_still_auto_renew: false },
				{ ID: 3, stored_details_id: '222', might_still_auto_renew: true },
			],
		} );
		const dialog = await askToRemove();
		expect( dialog ).toHaveTextContent( 'deletes the card from your WordPress.com account' );
		await waitFor( () => expect( dialog ).toHaveTextContent( '1 subscription uses it' ) );
		await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Cancel' } ) );
		expect( screen.getByText( 'Mastercard ending in 0426' ) ).toBeInTheDocument();
	} );

	it( 'takes a removed card off the list and picks the next way to pay', async () => {
		await renderStep();
		const deletion = nock( API )
			.post( '/rest/v1.1/me/stored-cards/111/delete' )
			.reply( 200, { success: true } );
		const dialog = await askToRemove();
		await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Remove' } ) );
		await waitFor( () => expect( radios() ).toEqual( [ '*Saved 222', 'Card', 'PayPal' ] ) );
		expect( deletion.isDone() ).toBe( true );
	} );

	it( 'keeps the card and says so when it can’t be removed', async () => {
		await renderStep();
		nock( API ).post( '/rest/v1.1/me/stored-cards/111/delete' ).reply( 500, {} );
		const dialog = await askToRemove();
		await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Remove' } ) );
		await waitFor( () =>
			expect( showNotice ).toHaveBeenCalledWith( expect.objectContaining( { status: 'error' } ) )
		);
		expect( radios()[ 0 ] ).toBe( '*Saved 111' );
	} );
} );
