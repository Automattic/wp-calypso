/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import SiteSelectorAddSite from '../add-site';

vi.mock( 'calypso/lib/paths/use-add-new-site-url', () => ( {
	useAddNewSiteUrl: () => '/start?ref=site-selector',
} ) );

describe( 'SiteSelectorAddSite', () => {
	it( 'links to the new-site flow by default', () => {
		renderWithProvider( <SiteSelectorAddSite /> );

		expect( screen.getByRole( 'link', { name: 'Add new site' } ) ).toHaveAttribute(
			'href',
			'/start?ref=site-selector'
		);
	} );

	it( 'adds the site in place, with its own label, when given a handler', async () => {
		const onClick = vi.fn();
		renderWithProvider(
			<SiteSelectorAddSite label="Create a new site with this theme" onClick={ onClick } />
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);
		expect( onClick ).toHaveBeenCalledTimes( 1 );
	} );
} );
