/**
 * @vitest-environment jsdom
 */
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createReduxStore, dispatch, register } from '@wordpress/data';
import { vi, type Mock } from 'vitest';
import { getBlockingMove } from '../../../utils/canvas-binding';
import { confirmDeletion } from '../confirm-deletion';

vi.mock( '../../../utils/canvas-binding', () => ( { getBlockingMove: vi.fn( () => null ) } ) );

register(
	createReduxStore( 'core/editor', {
		reducer: ( state = 0, action: { type: string } ) =>
			'CHANGE' === action.type ? state + 1 : state,
		actions: { change: () => ( { type: 'CHANGE' } ) },
	} )
);

const MOVE = { from: 'Home', to: 'Contact' };

const changeEditor = () =>
	act( async () => {
		await ( dispatch( 'core/editor' ) as { change: () => Promise< void > } ).change();
	} );

// Wrapped in an object, or awaiting this would also await the user's answer.
async function openDialog( titles: string[] ) {
	const answer = confirmDeletion( titles );

	await screen.findByRole( 'dialog', { name: 'Move to trash?' } );

	return { answer };
}

describe( 'confirmDeletion', () => {
	it( 'lists every record by title', async () => {
		const { answer } = await openDialog( [ 'About', '' ] );

		expect( screen.getAllByRole( 'listitem' ).map( ( item ) => item.textContent ) ).toEqual( [
			'About',
			'(no title)',
		] );

		await userEvent.click( screen.getByRole( 'button', { name: 'Cancel' } ) );
		await answer;
	} );

	it.each( [
		{ button: 'Move to trash', expected: true },
		{ button: 'Cancel', expected: false },
		{ button: 'Close', expected: false },
	] )(
		'answers $expected on $button, and leaves nothing behind',
		async ( { button, expected } ) => {
			const bodyChildren = document.body.childElementCount;
			const { answer } = await openDialog( [ 'About' ] );

			await userEvent.click( screen.getByRole( 'button', { name: button } ) );

			await expect( answer ).resolves.toBe( expected );
			await waitFor( () => expect( document.body.childElementCount ).toBe( bodyChildren ) );
		}
	);

	it( 'reads the titles out with the dialog', async () => {
		const { answer } = await openDialog( [ 'About' ] );

		expect( screen.getByRole( 'dialog' ) ).toHaveAccessibleDescription( /About/ );

		await userEvent.keyboard( '{Escape}' );
		await answer;
	} );

	it( 'closes as a no once the user leaves the page, and not before', async () => {
		const { answer } = await openDialog( [ 'About' ] );

		await changeEditor();
		expect( screen.getByRole( 'dialog' ) ).toBeVisible();

		( getBlockingMove as Mock ).mockReturnValueOnce( MOVE );
		await changeEditor();

		await expect( answer ).resolves.toBe( false );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	// The dialog hears of a move only on the editor's next change.
	it( 'does not take a yes given after the user left the page', async () => {
		const { answer } = await openDialog( [ 'About' ] );

		( getBlockingMove as Mock ).mockReturnValueOnce( MOVE );
		await userEvent.click( screen.getByRole( 'button', { name: 'Move to trash' } ) );

		await expect( answer ).resolves.toBe( false );
	} );

	it( 'does not open once the user has left the page', async () => {
		( getBlockingMove as Mock ).mockReturnValueOnce( MOVE );

		await expect( confirmDeletion( [ 'About' ] ) ).resolves.toBe( false );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	// The user may be typing in the chat when the dialog takes the focus.
	it( 'does not take a stray Enter as a yes', async () => {
		const { answer } = await openDialog( [ 'About' ] );
		const onAnswer = vi.fn();
		answer.then( onAnswer );

		await userEvent.keyboard( '{Enter}' );

		expect( onAnswer ).not.toHaveBeenCalled();

		await userEvent.keyboard( '{Escape}' );
		await expect( answer ).resolves.toBe( false );
	} );
} );
