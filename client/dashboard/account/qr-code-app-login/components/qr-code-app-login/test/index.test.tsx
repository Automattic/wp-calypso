/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import QRCodeAppLogin from '..';
import { render } from '../../../../../test-utils';

const API = 'https://public-api.wordpress.com';

function mockToken() {
	nock( API )
		.post( '/wpcom/v2/auth/qr-code-app/token' )
		.reply( 200, { token: 'TOKEN', encrypted: 'ENCRYPTED', expires: Date.now() / 1000 + 120 } );
}

function mockStatus( status: object ) {
	nock( API )
		.get( '/wpcom/v2/auth/qr-code-app/status' )
		.query( { token: 'TOKEN' } )
		.reply( 200, status );
}

function mockLogstash() {
	nock( API ).post( '/rest/v1.1/logstash' ).reply( 200 );
}

async function generateCode() {
	await userEvent.click( screen.getByRole( 'button', { name: 'Generate code' } ) );
}

describe( '<QRCodeAppLogin>', () => {
	test( 'shows the QR code and the steps once a code is generated', async () => {
		mockToken();
		mockStatus( { status: 'pending' } );
		const { recordTracksEvent } = render( <QRCodeAppLogin /> );

		await generateCode();

		expect( await screen.findByText( 'Open the WooCommerce app on your phone.' ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_token_created' );
	} );

	test( 'shows an error when no code can be generated', async () => {
		nock( API ).post( '/wpcom/v2/auth/qr-code-app/token' ).reply( 500, {} );
		mockLogstash();
		render( <QRCodeAppLogin /> );

		await generateCode();

		expect(
			await screen.findByText( 'Could not generate a sign-in code. Please try again later.' )
		).toBeVisible();
	} );

	test( 'cancels the sign-in when the wrong number is tapped', async () => {
		mockToken();
		mockStatus( { status: 'scanned', numbers: [ 3, 7, 11 ], device: 'Pixel 7' } );
		nock( API )
			.post( '/wpcom/v2/auth/qr-code-app/approve', { token: 'TOKEN', chosen_number: 3 } )
			.reply( 400, { code: 'wrong_number', message: 'Wrong number' } );
		mockLogstash();
		render( <QRCodeAppLogin /> );

		await generateCode();
		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Confirm sign-in by tapping 3' } )
		);

		expect(
			await screen.findByText( 'Login was rejected — this sign-in attempt has been cancelled.' )
		).toBeVisible();
	} );

	test( 'shows when the app has finished signing in', async () => {
		mockToken();
		mockStatus( { status: 'consumed' } );
		render( <QRCodeAppLogin /> );

		await generateCode();

		expect( await screen.findByText( 'Sign-in complete.' ) ).toBeVisible();
	} );
} );
