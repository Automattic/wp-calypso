/**
 * @vitest-environment jsdom
 */

import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import wp from 'calypso/lib/wp';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SubstackImporter } from '../index';
import type { SiteDetails } from '@automattic/data-stores';

vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn(), post: vi.fn() } } } ) );

const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL or try one like example.substack.com.";
const site = { ID: 456, slug: 'stepper.wordpress.com' } as SiteDetails;

function renderImporter( fromSite = '' ) {
	return renderWithProvider(
		<MemoryRouter>
			<SubstackImporter
				run={ false }
				siteId={ site.ID }
				siteSlug={ site.slug }
				site={ site }
				fromSite={ fromSite }
			/>
		</MemoryRouter>,
		{ queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ) }
	);
}

describe( '<SubstackImporter>', () => {
	beforeEach( () => {
		vi.resetAllMocks();
		vi.mocked( wp.req.get ).mockResolvedValue( { import_url: '' } );
	} );

	it( 'shows the server error with the typed URL when resetPaidNewsletter rejects', async () => {
		const user = userEvent.setup();
		vi.mocked( wp.req.post ).mockRejectedValueOnce( new Error( 'Invalid import URL' ) );

		renderImporter();
		await user.type( await screen.findByRole( 'textbox' ), 'nonexistent-test-domain.substack.co' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( SERVER_ERROR ) ).toBeVisible();
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'nonexistent-test-domain.substack.co' );
	} );

	it( 'shows the server error with fromSite when setOriginSite rejects on mount', async () => {
		vi.mocked( wp.req.post ).mockRejectedValueOnce( new Error( 'Invalid import URL' ) );

		renderImporter( 'bad-from-migration.substack.co' );

		expect( await screen.findByText( SERVER_ERROR ) ).toBeVisible();
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'bad-from-migration.substack.co' );
	} );
} );
