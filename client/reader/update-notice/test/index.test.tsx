/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import documentHead from 'calypso/state/document-head/reducer';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import UpdateNotice from '../index';

describe( 'UpdateNotice', () => {
	it( 'stays disabled and inert while inactive, then activates and drops focus on click', async () => {
		const user = userEvent.setup();
		const onClick = vi.fn();

		const { rerender } = renderWithProvider( <UpdateNotice count={ 0 } onClick={ onClick } />, {
			reducers: { documentHead, ui },
		} );

		const button = screen.getByRole( 'button' );
		expect( button ).toBeDisabled();
		expect( button.parentElement ).toHaveAttribute( 'inert' );

		rerender( <UpdateNotice count={ 3 } onClick={ onClick } /> );
		const activeButton = screen.getByRole( 'button', { name: /3 new posts/i } );
		expect( activeButton ).toBeEnabled();
		expect( activeButton.parentElement ).not.toHaveAttribute( 'inert' );

		await user.click( activeButton );
		expect( onClick ).toHaveBeenCalledTimes( 1 );
		expect( activeButton ).not.toHaveFocus();

		rerender( <UpdateNotice count={ 0 } onClick={ onClick } /> );
		expect( activeButton ).toBeDisabled();
		expect( activeButton.parentElement ).toHaveAttribute( 'inert' );
	} );
} );
