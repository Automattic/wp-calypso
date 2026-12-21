/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { render } from '../../../../test-utils';
import AskAiButton from '../ask-ai-button';

const siteUrl = 'https://preview-site.wordpress.com';

async function chooseTool( user: ReturnType< typeof userEvent.setup >, name: RegExp ) {
	await user.click( screen.getByRole( 'button', { name: 'Ask AI' } ) );
	await user.click( await screen.findByRole( 'menuitem', { name } ) );
}

const getNotices = () =>
	select( noticesStore )
		.getNotices()
		.map( ( notice ) => notice.content );

describe( '<AskAiButton>', () => {
	test( 'starts a chat about the site in the chosen tool', async () => {
		const user = userEvent.setup();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( null );
		const onChoose = vi.fn();
		render( <AskAiButton siteUrl={ siteUrl } onChoose={ onChoose } /> );

		await chooseTool( user, /^ChatGPT/ );

		const url = new URL( open.mock.calls[ 0 ][ 0 ] as string );
		expect( url.origin ).toBe( 'https://chatgpt.com' );
		expect( url.searchParams.get( 'q' ) ).toContain( siteUrl );
		expect( onChoose ).toHaveBeenCalledWith( 'chatgpt' );
	} );

	test( 'copies the instructions for any other tool', async () => {
		const user = userEvent.setup();
		render( <AskAiButton siteUrl={ siteUrl } onChoose={ vi.fn() } /> );

		await chooseTool( user, /^Copy instructions/ );

		await waitFor( () =>
			expect( getNotices() ).toContain( 'Copied the instructions. Paste them into your AI tool.' )
		);
		expect( await navigator.clipboard.readText() ).toContain( siteUrl );
	} );

	test( 'shows an error when the browser blocks copying', async () => {
		const user = userEvent.setup();
		vi.spyOn( navigator.clipboard, 'writeText' ).mockRejectedValue( new Error( 'Blocked' ) );
		render( <AskAiButton siteUrl={ siteUrl } onChoose={ vi.fn() } /> );

		await chooseTool( user, /^Copy instructions/ );

		await waitFor( () => expect( getNotices() ).toContain( 'Failed to copy the instructions.' ) );
	} );
} );
