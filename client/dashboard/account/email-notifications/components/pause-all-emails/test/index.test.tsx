/** @vitest-environment jsdom */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import Snackbars from '../../../../../app/snackbars';
import { renderLoaded } from '../../../../../test-utils';
import { PauseAllEmails } from '../index';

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

const renderWithSnackbars = ( ui: React.ReactElement, isAutomattician = false ) => {
	nock( 'https://public-api.wordpress.com:443' )
		.get( '/rest/v1.2/read/teams' )
		.reply( 200, {
			number: isAutomattician ? 1 : 0,
			teams: isAutomattician ? [ { slug: 'a8c', title: 'Automatticians' } ] : [],
		} );

	return renderLoaded(
		<>
			<Snackbars />
			{ ui }
		</>
	);
};

describe( 'PauseAllEmails', () => {
	test( 'renders unchecked when all emails are not blocked', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: false,
		} );

		await renderWithSnackbars( <PauseAllEmails /> );

		expect( await pauseCheckbox() ).not.toBeChecked();
		expect( await pauseCheckbox() ).toBeEnabled();
	} );

	test( 'disables pausing emails for Automatticians', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: false,
		} );

		await renderWithSnackbars( <PauseAllEmails />, true );

		expect( await pauseCheckbox() ).toBeDisabled();
		expect( await pauseCheckbox() ).not.toBeChecked();
		expect( await saveButton() ).toBeDisabled();
	} );

	test( 'renders checked when all emails are blocked', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: true,
		} );

		await renderWithSnackbars( <PauseAllEmails /> );
		expect( await pauseCheckbox() ).toBeChecked();
	} );

	test( 'cancels the change when the cancel button is clicked', async () => {
		nock( 'https://public-api.wordpress.com:443' ).get( '/rest/v1.1/me/settings' ).reply( 200, {
			subscription_delivery_email_blocked: false,
		} );

		await renderWithSnackbars( <PauseAllEmails /> );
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

		await renderWithSnackbars( <PauseAllEmails /> );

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

			await renderWithSnackbars( <PauseAllEmails />, isAutomattician );

			await userEvent.click( await pauseCheckbox() );
			await userEvent.click( await saveButton() );

			await waitFor( () => {
				const snackbar = notificationSnackBar();
				expect( snackbar ).toBeVisible();
				expect( snackbar ).toHaveTextContent( /All emails unpaused/ );
			} );
		}
	);
} );
