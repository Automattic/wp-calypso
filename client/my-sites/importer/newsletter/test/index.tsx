/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import wp from 'calypso/lib/wp';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import NewsletterImporter from '../index';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn(), post: vi.fn() } } } ) );

const SITE_SLUG = 'example.wordpress.com';
const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL or try one like example.substack.com.";
const initialState = {
	ui: { selectedSiteId: 123 },
	sites: { items: { 123: { ID: 123, slug: SITE_SLUG, URL: `https://${ SITE_SLUG }` } } },
	imports: { importerStatus: {}, importerLocks: {}, isImporterStatusHydrated: true },
};

function renderImporter() {
	return renderWithProvider( <NewsletterImporter siteSlug={ SITE_SLUG } engine="substack" />, {
		initialState,
		reducers: { ui: ( s = initialState.ui ) => s, imports: ( s = initialState.imports ) => s },
		queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
	} );
}

describe( '<NewsletterImporter>', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( wp.req.get ).mockResolvedValue( { import_url: '' } );
	} );

	it( 'stays on the form with the typed URL and server error when setOriginSite rejects', async () => {
		const user = userEvent.setup();
		vi.mocked( wp.req.post ).mockRejectedValueOnce( new Error( 'Invalid import URL' ) );

		renderImporter();
		await user.type( await screen.findByRole( 'textbox' ), 'nonexistent-test-domain.substack.co' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( SERVER_ERROR ) ).toBeVisible();
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'nonexistent-test-domain.substack.co' );
		expect( page ).not.toHaveBeenCalled();
	} );

	it( 'advances to the content step and navigates after setOriginSite resolves', async () => {
		const user = userEvent.setup();
		vi.mocked( wp.req.post ).mockResolvedValueOnce( {
			import_url: 'https://substack.com/@testauthor',
			steps: { content: { status: 'initial' } },
		} );

		renderImporter();
		await user.type( await screen.findByRole( 'textbox' ), 'https://substack.com/@testauthor' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( page ).toHaveBeenCalledWith(
				`/import/newsletter/substack/${ SITE_SLUG }/content?from=substack.com%2F%40testauthor`
			);
		} );
		expect( await screen.findByText( 'Content' ) ).toBeVisible();
	} );
} );
