/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { confirmDeletion } from '../confirm-deletion';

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
