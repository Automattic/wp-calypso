/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import documentHeadReducer from 'calypso/state/document-head/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ConfidenceStep from '..';
import { mockStepProps } from '../../test/helpers';

const render = ( props = {} ) => {
	const submit = vi.fn();
	const goBack = vi.fn();
	renderWithProvider(
		<MemoryRouter>
			<ConfidenceStep
				{ ...mockStepProps( { navigation: { submit, goBack }, stepName: 'confidence-step' } ) }
				from="source.example.com"
				{ ...props }
			/>
		</MemoryRouter>,
		{ reducers: { documentHead: documentHeadReducer, ui: uiReducer } }
	);
	return { submit, goBack };
};

describe( 'ConfidenceStep', () => {
	it( 'shows the source going to a new site, with what we’ll copy', () => {
		render();

		expect( screen.getByRole( 'heading', { name: 'We can copy your whole site' } ) ).toBeVisible();
		expect( screen.getByText( 'A new site' ) ).toBeVisible();
		expect( screen.getByText( 'On WordPress.com' ) ).toBeVisible();
		expect( screen.queryByText( 'From' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'What we’ll copy over' ) ).toBeVisible();
	} );

	it( 'names the source’s platform and the new site', () => {
		render( { platform: 'wix' } );

		expect( screen.getByText( 'On Wix today' ) ).toBeVisible();
		expect( screen.getByText( 'A new site' ) ).toBeVisible();
		expect( screen.getByText( 'On WordPress.com' ) ).toBeVisible();
		expect( screen.queryByText( 'From' ) ).not.toBeInTheDocument();
	} );

	it( 'names the new site as it’s told to', () => {
		render( { platform: 'wix', destinationTitle: 'A new site with a custom domain' } );

		expect( screen.getByText( 'A new site with a custom domain' ) ).toBeVisible();
		expect( screen.queryByText( 'A new site' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the copy it’s given', () => {
		render( {
			title: 'Ready to copy',
			subTitle: 'Your site runs on Wix. We’ll copy it to WordPress.com.',
			includesLabel: 'Why move to WordPress.com',
			includes: [ 'Your site is yours, on the open web', 'All of your images and files' ],
		} );

		expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
		expect(
			screen.getByText( 'Your site runs on Wix. We’ll copy it to WordPress.com.' )
		).toBeVisible();
		expect( screen.getByText( 'Why move to WordPress.com' ) ).toBeVisible();
		expect( screen.getAllByRole( 'listitem' ).map( ( item ) => item.textContent ) ).toEqual( [
			'Your site is yours, on the open web',
			'All of your images and files',
		] );
		expect( screen.queryByText( 'What we’ll copy over' ) ).not.toBeInTheDocument();
	} );

	it( 'labels the new site, the button and what comes next as it’s told to', async () => {
		const { submit } = render( {
			platform: 'wix',
			destinationTitle: 'A new WordPress.com site',
			destinationLabel: 'Set up automatically',
			continueLabel: 'Copy my site',
			continueNote: 'Next: pick a plan, or copy first and decide later.',
		} );

		expect( screen.getByText( 'Set up automatically' ) ).toBeVisible();
		expect( screen.queryByText( 'On WordPress.com' ) ).not.toBeInTheDocument();
		expect(
			screen.getByText( 'Next: pick a plan, or copy first and decide later.' )
		).toBeVisible();
		await userEvent.click( screen.getByRole( 'button', { name: 'Copy my site' } ) );

		expect( submit ).toHaveBeenCalledWith( { action: 'continue' } );
	} );

	it( 'continues', async () => {
		const { submit } = render();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( submit ).toHaveBeenCalledWith( { action: 'continue' } );
	} );

	it( 'leaves changing the source to the Back button', async () => {
		const { goBack } = render();

		expect(
			screen.queryByRole( 'button', { name: 'Change the site to copy' } )
		).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );

		expect( goBack ).toHaveBeenCalled();
	} );
} );
