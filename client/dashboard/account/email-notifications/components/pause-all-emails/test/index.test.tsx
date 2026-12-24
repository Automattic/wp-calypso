/** @vitest-environment jsdom */
import { readEmailSettingsQuery } from '@automattic/api-queries';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import Snackbars from '../../../../../app/snackbars';
import { queryClient, render } from '../../../../../test-utils';
import { PauseAllEmails } from '../index';
import type { ReadEmailSettings } from '@automattic/api-core';

const notificationSnackBar = () => {
	//Snackbar requires a custom matcher because it's aria-live is not supported by the testing library
	return document.getElementById( 'a11y-speak-polite' );
};

const confirmationModal = () => {
	return screen.queryByRole( 'dialog', { name: /Pause all emails\?/ } );
};
const saveButton = () => {
	return screen.findByRole( 'button', { name: /Save/ } );
};
const cancelButton = () => {
	return screen.findByRole( 'button', { name: /Cancel/ } );
};
const confirmButton = () => {
	return screen.findByRole( 'button', { name: /Yes, I want to pause all emails/ } );
};

const pauseCheckbox = () => {
	return screen.findByRole( 'checkbox', { name: /Pause all emails/ } );
};

const renderWithSnackbars = (
	ui: React.ReactElement,
	isAutomattician = false,
	emailSettings: Partial< ReadEmailSettings > = { current_subscriptions_off: null }
) => {
	nock( 'https://public-api.wordpress.com:443' )
		.get( '/rest/v1.2/read/teams' )
		.reply( 200, {
			number: isAutomattician ? 1 : 0,
			teams: isAutomattician ? [ { slug: 'a8c', title: 'Automatticians' } ] : [],
		} );

	if ( ! isAutomattician ) {
		nock( 'https://public-api.wordpress.com:443' )
			.get( '/rest/v1.1/read/email-settings' )
			.reply( 200, { settings: emailSettings } );
	}

	return render(
		<>
			<Snackbars />
			{ ui }
		</>,
		{ queryClient }
	);
};

describe( 'PauseAllEmails', () => {
	test( 'renders unchecked when all emails are not blocked', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: false,
		} );

		renderWithSnackbars( <PauseAllEmails /> );

		expect( await pauseCheckbox() ).not.toBeChecked();
		expect( await pauseCheckbox() ).toBeEnabled();
	} );

	test( 'disables pausing emails for Automatticians', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: false,
		} );

		renderWithSnackbars( <PauseAllEmails />, true );

		expect( await pauseCheckbox() ).toBeDisabled();
		expect( await pauseCheckbox() ).not.toBeChecked();
		expect( await saveButton() ).toBeDisabled();
	} );

	test( 'renders checked when all emails are blocked', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: true,
		} );

		renderWithSnackbars( <PauseAllEmails /> );
		expect( await pauseCheckbox() ).toBeChecked();
	} );

	test( 'cancels the change when the cancel button is clicked', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: false,
		} );

		renderWithSnackbars( <PauseAllEmails /> );
		await userEvent.click( await pauseCheckbox() );
		await userEvent.click( await saveButton() );

		await waitFor( async () => {
			expect( confirmationModal() ).toBeVisible();
		} );

		await userEvent.click( await cancelButton() );

		await waitFor( async () => {
			expect( confirmationModal() ).not.toBeInTheDocument();
		} );

		expect( await pauseCheckbox() ).not.toBeChecked();
	} );

	test( 'shows confirmation message when the user blocks all emails are paused', async () => {
		const initialSettings = {
			subscription_delivery_email_blocked: false,
		};
		const updatedSettings = {
			subscription_delivery_email_blocked: true,
		};

		nock( 'https://public-api.wordpress.com:443' )
			.get( '/rest/v1.1/me/settings' )
			.reply( 200, initialSettings );

		nock( 'https://public-api.wordpress.com:443' )
			.post( '/rest/v1.1/me/settings' )
			.reply( 200, updatedSettings );

		renderWithSnackbars( <PauseAllEmails /> );

		await userEvent.click( await pauseCheckbox() );
		await userEvent.click( await saveButton() );

		expect( await confirmationModal() ).toBeVisible();

		await userEvent.click( await confirmButton() );

		await waitFor( () => {
			const snackbar = notificationSnackBar();
			expect( snackbar ).toBeVisible();
			expect( snackbar ).toHaveTextContent( /All emails paused/ );
		} );
	} );

	test.each( [ false, true ] )(
		'allows unpausing emails (isAutomattician: %s)',
		async ( isAutomattician ) => {
			const initialSettings = {
				subscription_delivery_email_blocked: true,
			};
			const updatedSettings = {
				subscription_delivery_email_blocked: false,
			};

			nock( 'https://public-api.wordpress.com:443' )
				.get( '/rest/v1.1/me/settings' )
				.reply( 200, initialSettings );

			nock( 'https://public-api.wordpress.com:443' )
				.post( '/rest/v1.1/me/settings' )
				.reply( 200, updatedSettings );

			renderWithSnackbars( <PauseAllEmails />, isAutomattician );

			await userEvent.click( await pauseCheckbox() );
			await userEvent.click( await saveButton() );

			await waitFor( () => {
				const snackbar = notificationSnackBar();
				expect( snackbar ).toBeVisible();
				expect( snackbar ).toHaveTextContent( /All emails unpaused/ );
			} );
		}
	);

	describe( 'when the reader can turn off their current emails separately', () => {
		const renderSplitSettings = () => {
			nock( 'https://public-api.wordpress.com:443' )
				.get( '/rest/v1.1/me/settings' )
				.reply( 200, { subscription_delivery_email_blocked: false } );

			renderWithSnackbars( <PauseAllEmails />, false, { current_subscriptions_off: false } );
		};

		const mockUpdate = ( update: nock.DataMatcherMap, settings: object ) =>
			nock( 'https://public-api.wordpress.com:443' )
				.post( '/rest/v1.1/read/email-settings', update )
				.reply( 200, { settings } );

		const blockAllEmails = async () => {
			await userEvent.click( await screen.findByRole( 'checkbox', { name: 'Block all emails' } ) );
			await userEvent.click( await saveButton() );
			await userEvent.click( await screen.findByRole( 'button', { name: 'Block all emails' } ) );
		};

		test( 'turns current emails off and back on', async () => {
			mockUpdate( { switch_current_subscriptions: 'off' }, { current_subscriptions_off: true } );
			mockUpdate( { switch_current_subscriptions: 'on' }, { current_subscriptions_off: false } );
			renderSplitSettings();

			await userEvent.click(
				await screen.findByRole( 'button', {
					name: 'Turn off emails for all current subscriptions',
				} )
			);
			await userEvent.click( await screen.findByRole( 'button', { name: 'Turn them back on' } ) );

			await waitFor( () =>
				expect( notificationSnackBar() ).toHaveTextContent(
					'Your subscription emails are back on.'
				)
			);
		} );

		test( 'blocks all emails', async () => {
			mockUpdate( { block_all_emails: true }, { blocked: true } );
			renderSplitSettings();

			await blockAllEmails();

			await waitFor( () =>
				expect( notificationSnackBar() ).toHaveTextContent( 'All emails blocked.' )
			);
			expect( await screen.findByRole( 'checkbox', { name: 'Block all emails' } ) ).toBeChecked();
			expect( await saveButton() ).toBeDisabled();
		} );

		test( 'keeps a pause the reader chose before the setting loaded', async () => {
			nock( 'https://public-api.wordpress.com:443' )
				.get( '/rest/v1.1/me/settings' )
				.reply( 200, { subscription_delivery_email_blocked: false } )
				.post( '/rest/v1.1/me/settings', { subscription_delivery_email_blocked: true } )
				.reply( 200, { subscription_delivery_email_blocked: true } );
			renderWithSnackbars( <PauseAllEmails /> );

			await userEvent.click( await pauseCheckbox() );
			await act( async () => {
				queryClient.setQueryData( readEmailSettingsQuery().queryKey, {
					blocked: false,
					current_subscriptions_off: false,
				} );
			} );
			await userEvent.click( await saveButton() );
			await userEvent.click( await confirmButton() );

			expect( await screen.findByRole( 'checkbox', { name: 'Block all emails' } ) ).toBeChecked();
		} );

		test( 'shows what was saved when the API answers 200 with an error', async () => {
			mockUpdate( { block_all_emails: true }, { errors: { update_failed: [ 'Failed.' ] } } );
			renderSplitSettings();

			await screen.findByRole( 'checkbox', { name: 'Block all emails' } );
			nock( 'https://public-api.wordpress.com:443' )
				.get( '/rest/v1.1/me/settings' )
				.reply( 200, { subscription_delivery_email_blocked: true } )
				.get( '/rest/v1.1/read/email-settings' )
				.reply( 200, { settings: { blocked: true, current_subscriptions_off: false } } );
			await blockAllEmails();

			await waitFor( () =>
				expect( select( noticesStore ).getNotices() ).toContainEqual(
					expect.objectContaining( { status: 'error', content: 'Failed to block all emails.' } )
				)
			);
			await userEvent.click( await cancelButton() );
			expect( await screen.findByRole( 'checkbox', { name: 'Block all emails' } ) ).toBeChecked();
		} );
	} );
} );
