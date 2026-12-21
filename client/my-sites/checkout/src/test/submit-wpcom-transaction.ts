import { claimPreviewSite, createTransaction } from '@automattic/api-core';
import { vi } from 'vitest';
import submitWpcomTransaction from '../lib/submit-wpcom-transaction';
import { createAccount } from '../payment-method-helpers';
import type { PaymentProcessorOptions } from '../types/payment-processors';
import type { WPCOMTransactionEndpointRequestPayload } from '@automattic/wpcom-checkout';

vi.mock( '@automattic/api-core', () => ( {
	claimPreviewSite: vi.fn(),
	createTransaction: vi.fn(),
} ) );
vi.mock( '../payment-method-helpers', () => ( { createAccount: vi.fn() } ) );

const options = {
	claimPreviewId: 123,
	siteId: 123,
	createUserAndSiteBeforeTransaction: true,
} as PaymentProcessorOptions;

const getPayload = () =>
	( { cart: { products: [] } } ) as unknown as WPCOMTransactionEndpointRequestPayload;

describe( 'submitWpcomTransaction with a preview site to claim', () => {
	beforeEach( () => {
		vi.resetAllMocks();
		vi.mocked( createAccount ).mockResolvedValue( { success: true } as never );
	} );

	it( 'claims the preview with the new account, then buys for it without making another site', async () => {
		vi.mocked( claimPreviewSite ).mockResolvedValue( { blog_id: 123 } );

		await submitWpcomTransaction( getPayload(), options );

		expect( createAccount ).toHaveBeenCalledWith( expect.objectContaining( { siteId: 123 } ) );
		expect( vi.mocked( createAccount ).mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			vi.mocked( claimPreviewSite ).mock.invocationCallOrder[ 0 ]
		);
		expect( createTransaction ).toHaveBeenCalledWith( {
			cart: expect.objectContaining( { blog_id: 123, cart_key: 123 } ),
		} );
	} );

	it( 'charges nothing when the preview cannot be claimed', async () => {
		vi.mocked( claimPreviewSite ).mockRejectedValue( { code: 'preview_site_not_found' } );

		await expect( submitWpcomTransaction( getPayload(), options ) ).rejects.toThrow(
			/couldn’t find your preview site/
		);
		expect( createTransaction ).not.toHaveBeenCalled();
	} );
} );
