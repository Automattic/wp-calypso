/**
 * @vitest-environment jsdom
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SelectNewsletterForm from '../select-newsletter-form';

const DEFAULT_HELP =
	"Enter your Substack newsletter URL, like example.substack.com. We'll link you to your export settings.";
const EMAIL_ERROR =
	'That looks like an email address. Enter your Substack newsletter URL, like example.substack.com.';
const INVALID_URL_ERROR = 'Enter a valid Substack newsletter URL, like example.substack.com.';
const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL or try one like example.substack.com.";

describe( '<SelectNewsletterForm>', () => {
	it( 'rejects email addresses with a specific message and clears the error on edit', async () => {
		const user = userEvent.setup();
		const onContinue = vi.fn();
		const onChange = vi.fn();

		render(
			<SelectNewsletterForm
				value=""
				isError={ false }
				onContinue={ onContinue }
				onChange={ onChange }
			/>
		);

		const input = screen.getByRole( 'textbox' );
		const continueButton = screen.getByRole( 'button', { name: 'Continue' } );

		await user.type( input, 'name@gmail.com' );
		await user.click( continueButton );

		expect( onContinue ).not.toHaveBeenCalled();
		const alert = screen.getByRole( 'alert' );
		expect( alert ).toHaveTextContent( EMAIL_ERROR );
		expect( alert ).toBeVisible();
		expect( screen.getByRole( 'group' ) ).toHaveClass( 'is-error' );

		onChange.mockClear();
		await user.type( input, 'x' );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
		expect( screen.getByText( DEFAULT_HELP ) ).toBeVisible();
		expect( screen.getByRole( 'group' ) ).not.toHaveClass( 'is-error' );
	} );

	it.each( [
		'user:pass@example.com',
		'https://user@example.com',
		'https://:pass@example.com',
		'not-a-url',
		'12345',
	] )( 'rejects %s as an invalid URL without calling onContinue', async ( badInput ) => {
		const user = userEvent.setup();
		const onContinue = vi.fn();

		render( <SelectNewsletterForm value="" isError={ false } onContinue={ onContinue } /> );

		await user.type( screen.getByRole( 'textbox' ), badInput );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( onContinue ).not.toHaveBeenCalled();
		expect( screen.getByText( INVALID_URL_ERROR ) ).toBeVisible();
		expect( screen.queryByText( EMAIL_ERROR ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ '  substack.com/@john.doe  ', 'substack.com/@john.doe' ],
		[ 'example.com', 'example.com' ],
	] )( 'trims and accepts valid Substack handle or domain %s', async ( rawInput, expected ) => {
		const user = userEvent.setup();
		const onContinue = vi.fn();

		render( <SelectNewsletterForm value="" isError={ false } onContinue={ onContinue } /> );

		await user.type( screen.getByRole( 'textbox' ), rawInput );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( onContinue ).toHaveBeenCalledTimes( 1 );
		expect( onContinue ).toHaveBeenCalledWith( expected );
		expect( screen.queryByText( EMAIL_ERROR ) ).not.toBeInTheDocument();
		expect( screen.queryByText( INVALID_URL_ERROR ) ).not.toBeInTheDocument();
	} );

	it( 'announces the server error and focuses the input when mounted with isError', () => {
		render( <SelectNewsletterForm value="example.substack.co" isError onContinue={ vi.fn() } /> );

		const alert = screen.getByRole( 'alert' );
		expect( alert ).toHaveTextContent( SERVER_ERROR );
		expect( alert ).toBeVisible();

		const input = screen.getByRole( 'textbox' );
		expect( input ).toHaveValue( 'example.substack.co' );
		expect( input ).toHaveFocus();
		expect( input ).toHaveAccessibleDescription( SERVER_ERROR );
		expect( input ).toHaveAttribute( 'aria-invalid', 'true' );
		expect( screen.getByRole( 'group' ) ).toHaveClass( 'is-error' );
	} );

	it( 'prioritizes client validation error over server error', async () => {
		const user = userEvent.setup();
		const onContinue = vi.fn();

		render( <SelectNewsletterForm value="bad.substack.co" isError onContinue={ onContinue } /> );

		const input = screen.getByRole( 'textbox' );
		await user.clear( input );
		await user.type( input, 'name@gmail.com' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( onContinue ).not.toHaveBeenCalled();
		expect( screen.getByText( EMAIL_ERROR ) ).toBeVisible();
		expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();
	} );
} );
