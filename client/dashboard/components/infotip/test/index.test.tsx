/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from '@wordpress/components';
import { useState } from 'react';
import { vi } from 'vitest';
import { Infotip } from '../';
import { render } from '../../../test-utils';

describe( '<Infotip>', () => {
	test( 'shows the description when hovering the trigger', async () => {
		const user = userEvent.setup();
		render(
			<Infotip title="Domain removed" description="This domain is no longer here.">
				Domain removed
			</Infotip>
		);

		await user.hover( screen.getByRole( 'button', { name: 'Domain removed' } ) );

		const popover = await screen.findByRole( 'dialog', { name: 'Domain removed' } );
		expect( popover ).toHaveAccessibleDescription( 'This domain is no longer here.' );
	} );

	test( 'opens with the keyboard, and closes with Escape', async () => {
		const user = userEvent.setup();
		render(
			<Infotip title="Domain removed" description="This domain is no longer here.">
				Domain removed
			</Infotip>
		);

		await user.tab();
		await user.keyboard( '{Enter}' );
		expect( await screen.findByRole( 'dialog' ) ).toBeVisible();

		await user.keyboard( '{Escape}' );
		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		expect( screen.getByRole( 'button', { name: 'Domain removed' } ) ).toHaveFocus();
	} );

	test( 'explains why a button is disabled when the button is pressed', async () => {
		const user = userEvent.setup();
		render(
			<Infotip
				title="New report"
				description="You’ve used all your reports for this month."
				render={ <Button aria-disabled /> }
			>
				New report
			</Infotip>
		);

		await user.click( screen.getByRole( 'button', { name: 'New report' } ) );

		expect( await screen.findByRole( 'dialog' ) ).toHaveAccessibleDescription(
			'You’ve used all your reports for this month.'
		);
	} );

	test( 'leaves a button alone without a description', async () => {
		const user = userEvent.setup();
		const onClick = vi.fn();
		render(
			<Infotip title="New report" render={ <Button onClick={ onClick } /> }>
				New report
			</Infotip>
		);
		const button = screen.getByRole( 'button', { name: 'New report' } );

		await user.click( button );

		expect( onClick ).toHaveBeenCalledOnce();
		expect( button ).not.toHaveAttribute( 'aria-haspopup' );
		expect( button ).not.toHaveAttribute( 'aria-expanded' );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test( 'shows a description on hover that the button got after it was pressed', async () => {
		const user = userEvent.setup();
		function ClearButton() {
			const [ reason, setReason ] = useState< string >();
			return (
				<Infotip
					title="Clear"
					description={ reason }
					render={ <Button onClick={ () => setReason( 'You cleared the cache recently.' ) } /> }
				>
					Clear
				</Infotip>
			);
		}
		render( <ClearButton /> );
		const button = screen.getByRole( 'button', { name: 'Clear' } );
		await user.click( button );
		await user.unhover( button );

		await user.hover( button );

		expect( await screen.findByRole( 'dialog' ) ).toHaveAccessibleDescription(
			'You cleared the cache recently.'
		);
	} );
} );
