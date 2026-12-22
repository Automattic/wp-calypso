/**
 * @vitest-environment jsdom
 */

import '@testing-library/jest-dom';
import { onlineManager } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../../test-utils';
import AccountDeletionSection from '../index';
import type { User } from '@automattic/api-core';

function mockPurchases( purchases: object[] = [], monetizeSubscriptions: object[] = [] ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/me/purchases' )
		.reply( 200, purchases )
		.get( '/rest/v1.1/me/memberships/subscriptions' )
		.reply( 200, { subscriptions: monetizeSubscriptions } );
}

async function openConfirmation( user: UserEvent ) {
	mockPurchases();

	await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );
	await screen.findByRole( 'dialog', { name: 'Are you sure?' } );

	await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
	await screen.findByRole( 'dialog', { name: 'Confirm account deletion' } );
}

async function confirmDeletion( user: UserEvent ) {
	await openConfirmation( user );

	await user.type( screen.getByRole( 'textbox' ), 'testuser' );
	await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );
}

describe( '<AccountDeletionSection>', () => {
	describe( 'alternatives screen', () => {
		test( 'shows alternatives', async () => {
			const user = userEvent.setup();
			mockPurchases();

			render( <AccountDeletionSection />, {
				user: { username: 'testuser', site_count: 2 } as User,
			} );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			await screen.findByRole( 'dialog', { name: 'Are you sure?' } );
			expect( screen.getByText( 'Change your site’s address' ) ).toBeVisible();
			expect( screen.getByText( 'Delete a site' ) ).toBeVisible();
			expect( screen.getByText( 'Start a new site' ) ).toBeVisible();
		} );

		test( 'closes modal when Cancel is clicked', async () => {
			const user = userEvent.setup();
			mockPurchases();

			render( <AccountDeletionSection /> );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );
			await screen.findByRole( 'dialog', { name: 'Are you sure?' } );

			await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'confirmation screen', () => {
		afterEach( () => {
			vi.restoreAllMocks();
		} );

		test( 'requires the username before the account can be deleted', async () => {
			const user = userEvent.setup();
			render( <AccountDeletionSection /> );

			await openConfirmation( user );

			expect( screen.getByRole( 'button', { name: 'Delete account' } ) ).toBeDisabled();

			await user.type( screen.getByRole( 'textbox' ), 'testuser' );

			expect( screen.getByRole( 'button', { name: 'Delete account' } ) ).toBeEnabled();
		} );

		test( 'leaves for the account-closed page with the restore token', async () => {
			const user = userEvent.setup();
			const { router } = render( <AccountDeletionSection /> );
			vi.spyOn( router, 'navigate' ).mockResolvedValue();
			nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/account/close' )
				.reply( 200, { success: true, token: 'restore-token' } );

			await confirmDeletion( user );

			await waitFor( () =>
				expect( router.navigate ).toHaveBeenCalledWith(
					expect.objectContaining( {
						href: 'https://wordpress.com/me/account/closed?token=restore-token',
					} )
				)
			);
		} );

		test( 'leaves for the account-closed page when no restore token comes back', async () => {
			const user = userEvent.setup();
			const { router } = render( <AccountDeletionSection /> );
			vi.spyOn( router, 'navigate' ).mockResolvedValue();
			nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/account/close' )
				.reply( 200, { success: true } );

			await confirmDeletion( user );

			await waitFor( () =>
				expect( router.navigate ).toHaveBeenCalledWith(
					expect.objectContaining( { href: 'https://wordpress.com/me/account/closed' } )
				)
			);
		} );

		test( 'still leaves when the section is gone before the account is closed', async () => {
			const user = userEvent.setup();
			const { router, unmount } = render( <AccountDeletionSection /> );
			vi.spyOn( router, 'navigate' ).mockResolvedValue();
			let respond = () => {};
			const unmounted = new Promise< void >( ( resolve ) => {
				respond = resolve;
			} );
			nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/account/close' )
				.reply( async () => {
					await unmounted;
					return [ 200, { success: true, token: 'restore-token' } ];
				} );

			await confirmDeletion( user );
			unmount();
			respond();

			await waitFor( () =>
				expect( router.navigate ).toHaveBeenCalledWith(
					expect.objectContaining( {
						href: 'https://wordpress.com/me/account/closed?token=restore-token',
					} )
				)
			);
		} );

		test( 'skips the unsaved-changes prompt once the account is closed', async () => {
			const user = userEvent.setup();
			const { router } = render( <AccountDeletionSection /> );
			vi.spyOn( router, 'navigate' );
			// What the profile form registers while it has unsaved edits.
			const unblock = router.history.block( {
				blockerFn: () => true,
				enableBeforeUnload: true,
			} );
			nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/account/close' )
				.reply( 200, { success: true, token: 'restore-token' } );

			try {
				await confirmDeletion( user );

				await waitFor( () =>
					expect( router.navigate ).toHaveBeenCalledWith(
						expect.objectContaining( {
							href: 'https://wordpress.com/me/account/closed?token=restore-token',
						} )
					)
				);
				const unload = new Event( 'beforeunload', { cancelable: true } );
				window.dispatchEvent( unload );
				expect( unload.defaultPrevented ).toBe( false );
			} finally {
				unblock();
			}
		} );

		test( 'sends the request right away when the browser is offline', async () => {
			const user = userEvent.setup();
			const { router, unmount } = render( <AccountDeletionSection /> );
			vi.spyOn( router, 'navigate' ).mockResolvedValue();
			const scope = nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/account/close' )
				.replyWithError( 'Failed to fetch' );

			await openConfirmation( user );
			await user.type( screen.getByRole( 'textbox' ), 'testuser' );
			onlineManager.setOnline( false );

			try {
				await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

				await waitFor( () => expect( scope.isDone() ).toBe( true ) );
				await waitFor( () =>
					expect( screen.getByRole( 'button', { name: 'Delete account' } ) ).toBeEnabled()
				);
				expect( router.navigate ).not.toHaveBeenCalled();
			} finally {
				// Unmount first: coming back online refetches mounted queries, which would
				// take the next test's responses.
				unmount();
				onlineManager.setOnline( true );
			}
		} );

		test( 'stays on the page and lets the user retry when the account cannot be closed', async () => {
			const user = userEvent.setup();
			const { router } = render( <AccountDeletionSection /> );
			vi.spyOn( router, 'navigate' ).mockResolvedValue();
			nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/account/close' )
				.reply( 403, { error: 'atomic-site', message: 'Cannot close this account.' } )
				.post( '/rest/v1.1/me/account/close' )
				.reply( 200, { success: true, token: 'restore-token' } );

			await confirmDeletion( user );

			await waitFor( () =>
				expect( screen.getByRole( 'button', { name: 'Delete account' } ) ).toBeEnabled()
			);
			expect( router.navigate ).not.toHaveBeenCalled();

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			await waitFor( () =>
				expect( router.navigate ).toHaveBeenCalledWith(
					expect.objectContaining( {
						href: 'https://wordpress.com/me/account/closed?token=restore-token',
					} )
				)
			);
		} );
	} );

	describe( 'active purchases', () => {
		test( 'blocks deletion when user has active purchases', async () => {
			const user = userEvent.setup();
			mockPurchases( [
				{
					expiry_status: 'active',
					subscription_status: 'active',
					product_slug: 'pro_plan',
					is_refundable: true,
					is_cancelable: true,
				},
			] );

			render( <AccountDeletionSection /> );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			expect(
				await screen.findByText( 'You still have active purchases on your account.' )
			).toBeVisible();
		} );

		test( 'blocks deletion when user has an expired purchase still in its grace period', async () => {
			const user = userEvent.setup();
			mockPurchases( [
				{
					expiry_status: 'expired',
					subscription_status: 'active',
					product_slug: 'pro_plan',
					is_refundable: false,
					is_cancelable: true,
				},
			] );

			render( <AccountDeletionSection /> );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			expect(
				await screen.findByText( 'You still have active purchases on your account.' )
			).toBeVisible();
		} );

		test( 'does not block deletion when the only purchase has been removed', async () => {
			const user = userEvent.setup();
			mockPurchases( [
				{
					expiry_status: 'expired',
					subscription_status: 'inactive',
					product_slug: 'pro_plan',
					is_refundable: false,
					is_cancelable: true,
				},
			] );

			render( <AccountDeletionSection /> );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			// A removed purchase is not "cancelable", so the user proceeds to the
			// alternatives screen rather than being blocked.
			await screen.findByRole( 'dialog', { name: 'Are you sure?' } );
			expect(
				screen.queryByText( 'You still have active purchases on your account.' )
			).not.toBeInTheDocument();
		} );

		test( 'blocks deletion when user has a renewable newsletter subscription', async () => {
			const user = userEvent.setup();
			mockPurchases( [], [ { ID: '1', status: 'active', is_renewable: true } ] );

			render( <AccountDeletionSection /> );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			expect(
				await screen.findByText( 'You still have active purchases on your account.' )
			).toBeVisible();
		} );

		test( 'does not block deletion when the newsletter subscription does not renew', async () => {
			const user = userEvent.setup();
			mockPurchases( [], [ { ID: '1', status: 'active', is_renewable: false } ] );

			render( <AccountDeletionSection /> );

			await user.click( screen.getByRole( 'button', { name: 'Delete account' } ) );

			await screen.findByRole( 'dialog', { name: 'Are you sure?' } );
			expect(
				screen.queryByText( 'You still have active purchases on your account.' )
			).not.toBeInTheDocument();
		} );
	} );
} );
