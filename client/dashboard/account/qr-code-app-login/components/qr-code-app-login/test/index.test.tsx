/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import QRCodeAppLogin from '..';
import { render } from '../../../../../test-utils';

const API = 'https://public-api.wordpress.com';
const SCANNED = { status: 'scanned', numbers: [ 3, 7, 11 ], device: 'Pixel 7' };

function mockToken( expiresInSeconds = 120 ) {
	nock( API )
		.post( '/wpcom/v2/auth/qr-code-app/token' )
		.reply( 200, {
			token: 'TOKEN',
			encrypted: 'ENCRYPTED',
			expires: Date.now() / 1000 + expiresInSeconds,
		} );
}

function mockStatus( status: object ) {
	nock( API )
		.get( '/wpcom/v2/auth/qr-code-app/status' )
		.query( { token: 'TOKEN' } )
		.reply( 200, status );
}

function mockApproveError( code: string ) {
	nock( API ).post( '/wpcom/v2/auth/qr-code-app/approve' ).reply( 400, { code, message: code } );
	mockLogstash();
}

function mockLogstash() {
	nock( API ).post( '/rest/v1.1/logstash' ).reply( 200 );
}

async function generateCode() {
	await userEvent.click( screen.getByRole( 'button', { name: 'Generate code' } ) );
}

async function tapNumber( number: number ) {
	await userEvent.click(
		await screen.findByRole( 'button', { name: `Confirm sign-in by tapping ${ number }` } )
	);
}

describe( '<QRCodeAppLogin>', () => {
	test( 'shows the QR code and the steps once a code is generated', async () => {
		mockToken();
		mockStatus( { status: 'pending' } );
		const { recordTracksEvent } = render( <QRCodeAppLogin /> );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_page_view' );

		await generateCode();

		expect( await screen.findByText( 'Open the WooCommerce app on your phone.' ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_generate_clicked' );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_token_created' );
	} );

	test( 'does not request a code while disabled', async () => {
		render( <QRCodeAppLogin disabled /> );

		await generateCode();

		expect( screen.getByRole( 'button', { name: 'Generate code' } ) ).toBeDisabled();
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

	test( 'goes back to the start when Start over is clicked', async () => {
		nock( API ).post( '/wpcom/v2/auth/qr-code-app/token' ).reply( 500, {} );
		mockLogstash();
		const { recordTracksEvent } = render( <QRCodeAppLogin /> );

		await generateCode();
		await userEvent.click( await screen.findByRole( 'button', { name: 'Start over' } ) );

		expect( screen.getByRole( 'button', { name: 'Generate code' } ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_start_over' );
	} );

	test.each( [ 'pending', 'scanned', 'approved', 'consumed', 'expired', 'rejected' ] )(
		'records the %s status',
		async ( status ) => {
			mockToken();
			mockStatus( status === 'scanned' ? SCANNED : { status } );
			const { recordTracksEvent } = render( <QRCodeAppLogin /> );

			await generateCode();

			await waitFor( () =>
				expect( recordTracksEvent ).toHaveBeenCalledWith( `calypso_qr_app_login_${ status }` )
			);
		}
	);

	test( 'cancels the sign-in when the wrong number is tapped', async () => {
		mockToken();
		mockStatus( SCANNED );
		nock( API )
			.post( '/wpcom/v2/auth/qr-code-app/approve', { token: 'TOKEN', chosen_number: 3 } )
			.reply( 400, { code: 'wrong_number', message: 'Wrong number' } );
		mockLogstash();
		const { recordTracksEvent } = render( <QRCodeAppLogin /> );

		await generateCode();
		await tapNumber( 3 );

		expect(
			await screen.findByText( 'Login was rejected — this sign-in attempt has been cancelled.' )
		).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_approve_clicked' );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_wrong_number' );
	} );

	test( 'shows that the attempt expired when the code expires before it is approved', async () => {
		mockToken();
		mockStatus( SCANNED );
		mockApproveError( 'token_expired' );
		render( <QRCodeAppLogin /> );

		await generateCode();
		await tapNumber( 3 );

		expect( await screen.findByText( 'This sign-in attempt has expired.' ) ).toBeVisible();
	} );

	test( 'lets people try another number when approving fails', async () => {
		mockToken();
		mockStatus( SCANNED );
		mockApproveError( 'server_error' );
		const { recordTracksEvent } = render( <QRCodeAppLogin /> );

		await generateCode();
		await tapNumber( 3 );

		expect(
			await screen.findByText( 'Could not confirm sign-in. Please try again.' )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Confirm sign-in by tapping 7' } ) ).toBeEnabled();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_qr_app_login_approve_error', {
			error_code: 'server_error',
		} );
	} );

	test( 'keeps showing a finished sign-in after the code expires', async () => {
		mockToken( 0.2 );
		mockStatus( { status: 'consumed' } );
		const { recordTracksEvent } = render( <QRCodeAppLogin /> );

		await generateCode();
		expect( await screen.findByText( 'Sign-in complete.' ) ).toBeVisible();
		await new Promise( ( resolve ) => setTimeout( resolve, 500 ) );

		expect( screen.getByText( 'Sign-in complete.' ) ).toBeVisible();
		expect( recordTracksEvent ).not.toHaveBeenCalledWith( 'calypso_qr_app_login_expired' );
	} );
} );
