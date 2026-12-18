/** @vitest-environment jsdom */

import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import wp from 'calypso/lib/wp';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import AuthorMappingPane from '../author-mapping-pane';

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: { req: { get: vi.fn() } },
} ) );

const SITE_ID = 123;
const SITE_DOMAIN = 'example.wordpress.com';
const SOURCE_AUTHORS = [
	{ id: '101', name: 'Jane Doe' },
	{ id: '2', name: 'Draft Posts' },
];
const USER = ( ID ) => ( { ID, name: `User ${ ID }`, avatar_URL: 'https://example.com/a.png' } );

function renderPane( users ) {
	vi.mocked( wp.req.get ).mockResolvedValue( { found: users.length, users } );
	return renderWithProvider(
		<AuthorMappingPane
			siteId={ SITE_ID }
			sourceAuthors={ SOURCE_AUTHORS }
			sourceTitle="Substack"
			targetTitle="WordPress.com"
			onMap={ vi.fn() }
			onStartImport={ vi.fn() }
		/>,
		{
			initialState: {
				sites: {
					items: { [ SITE_ID ]: { ID: SITE_ID, URL: `https://${ SITE_DOMAIN }` } },
				},
			},
		}
	);
}

describe( 'Newsletter AuthorMappingPane', () => {
	it( 'shows neutral single-author copy with the site domain when drafts add a second source author', async () => {
		renderPane( [ USER( 1 ) ] );

		expect( await screen.findByText( /only author on the new site/ ) ).toBeVisible();
		expect( screen.getByText( SITE_DOMAIN, { selector: 'strong' } ) ).toBeVisible();
	} );

	it( 'shows neutral reassignment copy with the site domain on multi-user sites', async () => {
		renderPane( [ USER( 1 ), USER( 2 ) ] );

		expect( await screen.findByText( /reassign content from your original site/ ) ).toBeVisible();
		expect( screen.getByText( SITE_DOMAIN, { selector: 'strong' } ) ).toBeVisible();
	} );
} );
