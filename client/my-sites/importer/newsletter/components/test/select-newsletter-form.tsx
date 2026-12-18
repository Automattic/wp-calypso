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
	"We couldn't find a Substack newsletter at that address. Check the URL and try again.";

describe( '<SelectNewsletterForm>', () => {
	it( 'rejects email addresses with a specific message without calling onContinue', async () => {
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
		const errorText = screen.getByText( EMAIL_ERROR );
		expect( errorText ).toBeVisible();
		expect( errorText ).toHaveClass( 'is-error' );
		expect( screen.getByRole( 'group' ) ).toHaveClass( 'is-error' );

		await user.type( input, 'x' );

		expect( onChange ).toHaveBeenCalled();
		expect( screen.queryByText( EMAIL_ERROR ) ).not.toBeInTheDocument();
		expect( screen.getByText( DEFAULT_HELP ) ).toBeVisible();
		expect( screen.getByRole( 'group' ) ).not.toHaveClass( 'is-error' );
	} );

	it.each( [
		'https://user:pass@example.com',
		'user:pass@example.com',
		'https://user@example.com',
		'https://:pass@example.com',
		'not-a-url',
		'12345',
		'   ',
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
		[ '  substack.com/@name  ', 'substack.com/@name' ],
		[ 'substack.com/@john.doe', 'substack.com/@john.doe' ],
		[ 'https://substack.com/@john.doe', 'https://substack.com/@john.doe' ],
		[ 'example.com', 'example.com' ],
		[ 'example.substack.com', 'example.substack.com' ],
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

	it( 'shows the server error when isError is true and prioritizes client validation errors', async () => {
		const user = userEvent.setup();
		const onContinue = vi.fn();

		render( <SelectNewsletterForm value="bad.substack.co" isError onContinue={ onContinue } /> );

		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'bad.substack.co' );
		expect( screen.getByText( SERVER_ERROR ) ).toBeVisible();

		const input = screen.getByRole( 'textbox' );
		const continueButton = screen.getByRole( 'button', { name: 'Continue' } );

		await user.clear( input );
		await user.type( input, 'name@gmail.com' );
		await user.click( continueButton );

		expect( onContinue ).not.toHaveBeenCalled();
		expect( screen.getByText( EMAIL_ERROR ) ).toBeVisible();
		expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();

		await user.clear( input );
		await user.type( input, 'https://user:pass@example.com' );
		await user.click( continueButton );

		expect( onContinue ).not.toHaveBeenCalled();
		expect( screen.getByText( INVALID_URL_ERROR ) ).toBeVisible();
		expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();
	} );
} );
