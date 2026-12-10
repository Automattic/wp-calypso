/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import WpcomGiftThankYou from '../wpcom-gift-thank-you';
import type { Receipt, WpcomGift } from '@automattic/api-core';

vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/layout/masterbar/masterbar', () => ( {
	default: ( { children }: { children: React.ReactNode } ) => <header>{ children }</header>,
} ) );

const receipt = {
	id: 456,
	currency: 'USD',
	checkout_type: 'wpcom_gift',
	amount_integer: 9600,
	items: [
		{
			wpcom_product_slug: 'value_bundle',
			product: 'WordPress.com Premium',
			site_id: 123,
		},
	],
} as Receipt;

const gift: WpcomGift = {
	recipient_name: 'Ada',
	recipient_email: 'ada@example.com',
	has_message: true,
	claim_url: 'https://wordpress.com/checkout/gift/claim/123/abc',
	is_claimed: false,
};

function mockReceipt( status = 200, body: Partial< Receipt > | { code: string } = receipt ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/me/billing-history/receipt/456' )
		.query( true )
		.reply( status, body );
}

function mockGift( status: number, body: Partial< WpcomGift > | { code: string } ) {
	mockReceipt();
	return nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/gifts/123' )
		.reply( status, body );
}

function renderPage() {
	return render(
		<QueryClientProvider
			client={ new QueryClient( { defaultOptions: { queries: { retry: false } } } ) }
		>
			<WpcomGiftThankYou receiptId={ 456 } />
		</QueryClientProvider>
	);
}

describe( 'WpcomGiftThankYou', () => {
	afterEach( () => {
		nock.cleanAll();
	} );

	it( 'says who the gift went to and what was paid', async () => {
		mockGift( 200, gift );
		renderPage();

		expect(
			await screen.findByRole( 'heading', { name: 'Your gift is on its way to Ada.' } )
		).toBeVisible();
		expect( screen.getByText( /with your message\. Ada can claim it/ ) ).toBeVisible();
		expect( screen.getByText( 'ada@example.com', { selector: 'strong' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Copy gift link' } ) ).toBeVisible();

		expect( screen.getByRole( 'heading', { name: 'Gift status' } ) ).toBeVisible();
		expect( screen.getByText( 'Sent' ) ).toBeVisible();
		expect( screen.getByText( 'To' ) ).toBeVisible();
		expect( screen.getByText( 'Ada' ) ).toBeVisible();
		expect( screen.getByText( 'WordPress.com Premium, one year' ) ).toBeVisible();
		expect( screen.getByText( '$96 · no auto-renewal' ) ).toBeVisible();
	} );

	it( 'leaves the message out when there was none', async () => {
		mockGift( 200, { ...gift, has_message: false } );
		renderPage();

		expect( await screen.findByText( /Ada can claim it/ ) ).toBeVisible();
		expect( screen.queryByText( /with your message/ ) ).not.toBeInTheDocument();
	} );

	it( 'copies the gift link', async () => {
		const user = userEvent.setup();
		mockGift( 200, gift );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Copy gift link' } ) );

		expect( await screen.findByRole( 'button', { name: 'Copied!' } ) ).toBeVisible();
		expect( await navigator.clipboard.readText() ).toBe( gift.claim_url );
	} );

	it( 'shows the gift link when it can’t be copied', async () => {
		const user = userEvent.setup();
		vi.spyOn( navigator.clipboard, 'writeText' ).mockRejectedValue( new Error( 'denied' ) );
		mockGift( 200, gift );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Copy gift link' } ) );

		expect( await screen.findByText( new RegExp( gift.claim_url ) ) ).toBeVisible();
	} );

	it( 'still thanks the buyer when the gift can’t be loaded', async () => {
		const request = mockGift( 404, { code: 'gift_not_found' } );
		renderPage();

		expect(
			await screen.findByRole( 'heading', { name: 'Your gift is on its way.' } )
		).toBeVisible();
		await vi.waitFor( () => expect( request.isDone() ).toBe( true ) );

		expect( screen.getByRole( 'heading', { name: 'Your gift is on its way.' } ) ).toBeVisible();
		expect(
			screen.getByText(
				'They can claim it whenever they’re ready. No checkout, no payment details.'
			)
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Copy gift link' } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'To' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'WordPress.com Premium, one year' ) ).toBeVisible();
		expect( screen.getByText( '$96 · no auto-renewal' ) ).toBeVisible();
	} );

	it( 'shows a claimed gift as claimed', async () => {
		mockGift( 200, { ...gift, is_claimed: true } );
		renderPage();

		expect( await screen.findByText( 'Claimed' ) ).toBeVisible();
		expect( screen.queryByText( 'Sent' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Copy gift link' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'heading', { name: 'Ada has claimed your gift.' } ) ).toBeVisible();
		expect( screen.queryByText( /on its way/ ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /can claim it/ ) ).not.toBeInTheDocument();
	} );

	it( 'shows only the WordPress.com logo in the header', async () => {
		mockGift( 200, gift );
		const { container } = renderPage();

		expect(
			await screen.findByRole( 'heading', { name: /Your gift is on its way/ } )
		).toBeVisible();
		const header = container.querySelector( 'header' ) as HTMLElement;
		expect( header.querySelector( '.checkout-thank-you__logo' ) ).toBeVisible();
		expect( within( header ).queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( within( header ).queryByRole( 'button' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the loading placeholder until the receipt arrives', async () => {
		mockGift( 200, gift );
		renderPage();

		expect( screen.getByRole( 'progressbar', { name: 'Loading…' } ) ).toBeVisible();
		expect(
			await screen.findByRole( 'heading', { name: /Your gift is on its way/ } )
		).toBeVisible();
		expect( screen.queryByRole( 'progressbar' ) ).not.toBeInTheDocument();
	} );

	it( 'still thanks the buyer when the receipt can’t be loaded', async () => {
		mockReceipt( 404, { code: 'receipt_not_found' } );
		renderPage();

		expect(
			await screen.findByRole( 'heading', { name: 'Your gift is on its way.' } )
		).toBeVisible();
		expect( screen.queryByText( 'Paid' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Copy gift link' } ) ).not.toBeInTheDocument();
	} );
} );
