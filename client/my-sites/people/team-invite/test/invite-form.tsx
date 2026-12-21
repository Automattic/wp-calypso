/**
 * @vitest-environment jsdom
 */
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import invites from 'calypso/state/invites/reducer';
import siteSettings from 'calypso/state/site-settings/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import InviteForm from '../invite-form';

const mockValidateTokens = vi.hoisted( () =>
	vi.fn< ( ...args: unknown[] ) => { type: string } >( () => ( { type: 'TEST_VALIDATE_TOKENS' } ) )
);
vi.mock( 'calypso/state/invites/actions', () => ( {
	validateTokens: mockValidateTokens,
	sendInvites: () => ( { type: 'TEST_SEND_INVITES' } ),
} ) );
vi.mock( 'calypso/my-sites/people/role-select', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/people/contractor-select', () => ( { default: () => null } ) );

function render( errors: Record< string, { message: string } > ) {
	return renderWithProvider( <InviteForm />, {
		reducers: { invites, siteSettings },
		initialState: {
			invites: { validation: { progress: false, errors }, inviting: {} },
		},
	} );
}

async function typeToken( index: number, value: string ) {
	const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
	await user.clear( getTokenInput( index ) );
	if ( value ) {
		await user.type( getTokenInput( index ), value );
	}
}

function getTokenInput( index: number ) {
	return document.getElementById( `token-${ index }` ) as HTMLInputElement;
}

describe( 'InviteForm', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		mockValidateTokens.mockClear();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'shows validation errors only on inputs with a value', async () => {
		render( {
			'': { message: 'Empty value' },
			'not-a-user': { message: 'User does not exist' },
		} );

		await typeToken( 0, 'first@example.com' );
		await typeToken( 1, 'not-a-user' );
		await typeToken( 0, '' );

		expect( screen.getByText( 'User does not exist' ) ).toBeVisible();
		expect( screen.queryByText( 'Empty value' ) ).not.toBeInTheDocument();
		expect( getTokenInput( 0 ) ).not.toHaveClass( 'is-error' );
		expect( getTokenInput( 1 ) ).toHaveClass( 'is-error' );
		expect( getTokenInput( 2 ) ).not.toHaveClass( 'is-error' );
	} );

	it( 'does not send empty values for validation', async () => {
		render( {} );

		await typeToken( 0, 'first@example.com' );
		await typeToken( 1, 'second@example.com' );
		await typeToken( 0, '' );
		await typeToken( 1, 'second@example.org' );
		act( () => vi.runAllTimers() );

		expect( mockValidateTokens ).toHaveBeenCalledTimes( 1 );
		expect( mockValidateTokens.mock.calls[ 0 ][ 1 ] ).toEqual( [ 'second@example.org' ] );
	} );
} );
