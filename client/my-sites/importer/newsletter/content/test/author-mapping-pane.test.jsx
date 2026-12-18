/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import wp from 'calypso/lib/wp';
import AuthorMappingPane from '../author-mapping-pane';

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: { req: { get: vi.fn() } },
} ) );

const SITE_ID = 123;
const SITE_DOMAIN = 'example.wordpress.com';

const ONE_SOURCE_AUTHOR = [ { id: '101', login: 'Jane Doe', name: 'Jane Doe' } ];
const TWO_SOURCE_AUTHORS = [
	{ id: '101', login: 'Jane Doe', name: 'Jane Doe' },
	{ id: '2', login: 'Draft', name: 'Draft Posts' },
];

const TARGET_USER_ONE = {
	ID: 1,
	login: 'owner',
	name: 'Site Owner',
	display_name: 'Site Owner',
	avatar_URL: 'https://example.com/avatar-1.png',
};
const TARGET_USER_TWO = {
	ID: 2,
	login: 'editor',
	name: 'Site Editor',
	display_name: 'Site Editor',
	avatar_URL: 'https://example.com/avatar-2.png',
};

const createStore = configureStore();

function renderAuthorMappingPane( { sourceAuthors, targetUsers } ) {
	vi.mocked( wp.req.get ).mockImplementation( ( path ) => {
		if ( path === `/sites/${ SITE_ID }/users` ) {
			return Promise.resolve( {
				found: targetUsers.length,
				users: targetUsers,
			} );
		}
		return Promise.resolve( {} );
	} );

	const store = createStore( {
		sites: {
			items: {
				[ SITE_ID ]: {
					ID: SITE_ID,
					URL: `https://${ SITE_DOMAIN }`,
					slug: SITE_DOMAIN,
				},
				456: {
					ID: 456,
					URL: 'https://other.wordpress.com',
					slug: 'other.wordpress.com',
				},
			},
		},
	} );

	const queryClient = new QueryClient( {
		defaultOptions: {
			queries: {
				retry: false,
			},
		},
	} );

	return render(
		<Provider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<AuthorMappingPane
					siteId={ SITE_ID }
					sourceAuthors={ sourceAuthors }
					sourceTitle="Substack"
					targetTitle="WordPress.com"
					sourceType="Substack"
					onMap={ vi.fn() }
					onStartImport={ vi.fn() }
				/>
			</QueryClientProvider>
		</Provider>
	);
}

describe( 'Newsletter AuthorMappingPane', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it.each( [
		{
			label: '1 source author, 1 target user',
			sourceAuthors: ONE_SOURCE_AUTHOR,
			targetUsers: [ TARGET_USER_ONE ],
			expectedDescription: `Your file is ready to be imported into ${ SITE_DOMAIN }. We'll assign you as the author of all imported content.`,
		},
		{
			label: '2 source authors (including Draft Posts), 1 target user',
			sourceAuthors: TWO_SOURCE_AUTHORS,
			targetUsers: [ TARGET_USER_ONE ],
			expectedDescription: `Your file is ready to be imported into ${ SITE_DOMAIN }. As you're the only author on the new site, we'll assign all imported content to you.`,
		},
		{
			label: '1 source author, 2 target users',
			sourceAuthors: ONE_SOURCE_AUTHOR,
			targetUsers: [ TARGET_USER_ONE, TARGET_USER_TWO ],
			expectedDescription: `Your file is ready to be imported into ${ SITE_DOMAIN }. Please reassign content from your original site's author to a user on this site.`,
		},
		{
			label: '2 source authors (including Draft Posts), 2 target users',
			sourceAuthors: TWO_SOURCE_AUTHORS,
			targetUsers: [ TARGET_USER_ONE, TARGET_USER_TWO ],
			expectedDescription: `Your file is ready to be imported into ${ SITE_DOMAIN }. Please reassign content from your original site's authors to users on this site.`,
		},
	] )(
		'renders neutral import copy with the site domain for every source and target author count ($label)',
		async ( { sourceAuthors, targetUsers, expectedDescription } ) => {
			renderAuthorMappingPane( { sourceAuthors, targetUsers } );

			const description = await screen.findByText(
				( _content, element ) =>
					element?.classList.contains( 'importer__mapping-description' ) &&
					element.textContent === expectedDescription
			);
			expect( description ).toBeVisible();

			await waitFor( () => {
				expect( screen.getByText( SITE_DOMAIN, { selector: 'strong' } ) ).toBeVisible();
			} );

			expect( screen.queryByText( /multiple authors/i ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'heading', { name: 'Author mapping' } ) ).toBeVisible();
			expect( screen.getByText( 'Substack' ) ).toBeVisible();
			expect( screen.getByText( 'WordPress.com' ) ).toBeVisible();
		}
	);
} );
