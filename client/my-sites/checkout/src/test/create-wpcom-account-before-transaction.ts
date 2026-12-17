import { vi } from 'vitest';
import { createWpcomAccountBeforeTransaction } from '../lib/create-wpcom-account-before-transaction';
import type { PaymentProcessorOptions } from '../types/payment-processors';
import type { RequestCart } from '@automattic/shopping-cart';

const createAccount = vi.fn();
vi.mock( '../payment-method-helpers', () => ( {
	createAccount: ( ...args: unknown[] ) => createAccount( ...args ),
} ) );

const cart = { products: [] } as unknown as RequestCart;

function optionsWith( onAccountCreated = vi.fn() ) {
	return {
		onAccountCreated,
		contactDetails: { email: { value: 'a@example.com' } },
	} as unknown as PaymentProcessorOptions & { onAccountCreated: ReturnType< typeof vi.fn > };
}

describe( 'createWpcomAccountBeforeTransaction', () => {
	beforeEach( () => createAccount.mockReset() );

	it( 'says when it created an account', async () => {
		createAccount.mockResolvedValue( {
			success: true,
			bearer_token: 'token',
			username: 'quietharbor',
			user_id: 42,
			blog_details: { blogid: '123' },
		} );
		const options = optionsWith();
		await createWpcomAccountBeforeTransaction( cart, options );
		expect( options.onAccountCreated ).toHaveBeenCalledWith( {
			userId: 42,
			username: 'quietharbor',
			email: 'a@example.com',
		} );
	} );

	it( 'says nothing when the account was already there (a retry)', async () => {
		createAccount.mockResolvedValue( { success: true } );
		const options = optionsWith();
		await createWpcomAccountBeforeTransaction( cart, options );
		expect( options.onAccountCreated ).not.toHaveBeenCalled();
	} );
} );
