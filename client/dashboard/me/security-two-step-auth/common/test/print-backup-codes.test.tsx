/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../test-utils';
import PrintBackupCodes from '../print-backup-codes';

const codes = [ '11111111', '22222222' ];

function mockGenerateBackupCodes() {
	return nock( 'https://public-api.wordpress.com' )
		.post( '/rest/v1.1/me/two-step/backup-codes/new' )
		.reply( 200, { codes } );
}

describe( '<PrintBackupCodes>', () => {
	afterEach( () => nock.cleanAll() );

	test( 'generates codes only once the user asks for them', async () => {
		const scope = mockGenerateBackupCodes();
		render( <PrintBackupCodes generateOnMount={ false } /> );

		const generateButton = await screen.findByRole( 'button', { name: 'Generate new codes' } );
		expect( screen.getByText( /Your previous codes will no longer work/ ) ).toBeVisible();
		expect( scope.isDone() ).toBe( false );

		await userEvent.click( generateButton );

		expect( await screen.findByText( codes[ 0 ] ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
	} );

	test( 'generates codes on mount when asked to', async () => {
		const scope = mockGenerateBackupCodes();
		render( <PrintBackupCodes generateOnMount /> );

		expect( await screen.findByText( codes[ 0 ] ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
		expect(
			screen.queryByRole( 'button', { name: 'Generate new codes' } )
		).not.toBeInTheDocument();
	} );
} );
