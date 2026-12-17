/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Infotip } from '../';
import { render } from '../../../test-utils';

describe( '<Infotip>', () => {
	test( 'shows its content when hovering the icon', async () => {
		const user = userEvent.setup();
		render( <Infotip>This domain is no longer here.</Infotip> );

		await user.hover( screen.getByRole( 'button', { name: 'More information' } ) );

		const popover = await screen.findByRole( 'dialog', { name: 'More information' } );
		expect( popover ).toHaveAccessibleDescription( 'This domain is no longer here.' );
	} );

	test( 'opens with the keyboard, and closes with Escape', async () => {
		const user = userEvent.setup();
		render( <Infotip label="Domain removed">This domain is no longer here.</Infotip> );

		await user.tab();
		await user.keyboard( '{Enter}' );
		expect( await screen.findByRole( 'dialog', { name: 'Domain removed' } ) ).toBeVisible();

		await user.keyboard( '{Escape}' );
		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		expect( screen.getByRole( 'button', { name: 'Domain removed' } ) ).toHaveFocus();
	} );

	test( 'keeps links in its content reachable', async () => {
		const user = userEvent.setup();
		render(
			<Infotip>
				Read about it. <a href="https://example.com">Learn more</a>
			</Infotip>
		);

		await user.click( screen.getByRole( 'button', { name: 'More information' } ) );

		expect( await screen.findByRole( 'link', { name: 'Learn more' } ) ).toBeVisible();
	} );
} );
