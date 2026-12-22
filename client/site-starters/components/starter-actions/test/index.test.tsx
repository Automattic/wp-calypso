/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { StarterActions } from '../index';

const recordEvent = vi.fn();

vi.mock( '@automattic/i18n-utils', () => ( {
	localizeUrl: ( url: string ) => url,
	useLocale: () => 'en',
} ) );

vi.mock( 'calypso/site-starters/hooks/use-record-site-starters-event', () => ( {
	getAnswerCounts: ( answers: string[] ) => ( { answers: answers.length } ),
	useRecordSiteStartersEvent: () => recordEvent,
} ) );

describe( 'StarterActions with onStart', () => {
	beforeEach( () => {
		recordEvent.mockReset();
	} );

	function renderWithForm( onStart: () => void, onSubmit: () => void ) {
		render(
			<>
				<form id="starter-form" onSubmit={ onSubmit }>
					<label htmlFor="site-name">Site name</label>
					<input id="site-name" name="site_name" />
				</form>
				<StarterActions slug="plumber" source="sidebar" formId="starter-form" onStart={ onStart } />
			</>
		);
	}

	// Browsers turn Enter in the form's text field into a click on its submit button, even one
	// outside the form with a `form` attribute. user-event doesn't model that, so check the wiring.
	it( 'is the form’s submit button, so Enter in the site name clicks it', () => {
		renderWithForm( vi.fn(), vi.fn() );

		const button = screen.getByRole( 'button', { name: 'Start with this design' } );
		expect( button ).toHaveAttribute( 'type', 'submit' );
		expect( button ).toHaveAttribute( 'form', 'starter-form' );
	} );

	it( 'starts the build without posting the form', async () => {
		const user = userEvent.setup();
		const onStart = vi.fn();
		const onSubmit = vi.fn( ( event: Event ) => event.preventDefault() );
		renderWithForm( onStart, onSubmit as unknown as () => void );

		await user.click( screen.getByRole( 'button', { name: 'Start with this design' } ) );

		expect( onStart ).toHaveBeenCalledTimes( 1 );
		expect( onSubmit ).not.toHaveBeenCalled();
	} );

	it( 'records the start click when it starts the build', async () => {
		const user = userEvent.setup();
		const onStart = vi.fn();
		renderWithForm( onStart, vi.fn() );

		await user.click( screen.getByRole( 'button', { name: 'Start with this design' } ) );

		expect( onStart ).toHaveBeenCalledTimes( 1 );
		expect( recordEvent ).toHaveBeenCalledWith( 'calypso_site_starters_start_click', {
			source: 'sidebar',
			answers: 0,
		} );
	} );
} );
