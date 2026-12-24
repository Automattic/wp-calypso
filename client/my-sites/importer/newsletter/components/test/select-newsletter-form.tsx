/**
 * @vitest-environment jsdom
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SelectNewsletterForm from '../select-newsletter-form';

const EMAIL_ERROR =
	'That looks like an email address. Enter your Substack newsletter URL, like example.substack.com.';
const INVALID_URL_ERROR = 'Enter a valid Substack newsletter URL, like example.substack.com.';
const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL and try again.";

async function submit( value: string, onChange?: () => void ) {
	const user = userEvent.setup();
	const onContinue = vi.fn();
	render(
		<SelectNewsletterForm
			value=""
			isError={ false }
			onContinue={ onContinue }
			onChange={ onChange }
		/>
	);
	await user.type( screen.getByRole( 'textbox' ), value );
	await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
	return { user, onContinue };
}

describe( '<SelectNewsletterForm>', () => {
	it.each( [
		[ 'name@gmail.com', EMAIL_ERROR ],
		[ 'john.doe@substack.com', EMAIL_ERROR ],
		[ 'https://user:pass@example.com', INVALID_URL_ERROR ],
		[ '12345', INVALID_URL_ERROR ],
	] )( 'rejects %s without calling onContinue', async ( badInput, expectedError ) => {
		const { onContinue } = await submit( badInput );

		expect( onContinue ).not.toHaveBeenCalled();
		expect( screen.getByRole( 'alert' ) ).toHaveTextContent( expectedError );
	} );

	it( 'clears a validation error and notifies onChange when edited', async () => {
		const onChange = vi.fn();
		const { user } = await submit( 'name@gmail.com', onChange );
		onChange.mockClear();

		await user.type( screen.getByRole( 'textbox' ), 'x' );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
	} );

	it( 'trims and submits valid Substack handle URLs', async () => {
		const { onContinue } = await submit( '  substack.com/@john.doe  ' );

		expect( onContinue ).toHaveBeenCalledWith( 'substack.com/@john.doe' );
		expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'example@substack.com', 'https://example.substack.com' ],
		[ 'My-Letter+weekly@Substack.com', 'https://my-letter.substack.com' ],
	] )( 'submits the publication URL for %s', async ( email, expectedUrl ) => {
		const { onContinue } = await submit( email );

		expect( onContinue ).toHaveBeenCalledWith( expectedUrl );
		expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
	} );

	it( 'announces the server error and focuses the input when mounted with isError', () => {
		render( <SelectNewsletterForm value="example.substack.co" isError onContinue={ vi.fn() } /> );

		const input = screen.getByRole( 'textbox' );
		expect( screen.getByRole( 'alert' ) ).toHaveTextContent( SERVER_ERROR );
		expect( input ).toHaveFocus();
		expect( input ).toHaveAccessibleDescription( SERVER_ERROR );
		expect( input ).toHaveAttribute( 'aria-invalid', 'true' );
	} );
} );
