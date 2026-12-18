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

const ONE_SOURCE_AUTHOR = [ { id: '101', name: 'Jane Doe' } ];
const TWO_SOURCE_AUTHORS = [
	{ id: '101', name: 'Jane Doe' },
	{ id: '2', name: 'Draft Posts' },
];

const TARGET_USER_ONE = {
	ID: 1,
	name: 'Site Owner',
	display_name: 'Site Owner',
	avatar_URL: 'https://example.com/avatar-1.png',
};
const TARGET_USER_TWO = {
	ID: 2,
	name: 'Site Editor',
	display_name: 'Site Editor',
	avatar_URL: 'https://example.com/avatar-2.png',
};

describe( 'Newsletter AuthorMappingPane', () => {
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
			vi.mocked( wp.req.get ).mockResolvedValue( {
				found: targetUsers.length,
				users: targetUsers,
			} );

			renderWithProvider(
				<AuthorMappingPane
					siteId={ SITE_ID }
					sourceAuthors={ sourceAuthors }
					sourceTitle="Substack"
					targetTitle="WordPress.com"
					onMap={ vi.fn() }
					onStartImport={ vi.fn() }
				/>,
				{
					initialState: {
						sites: {
							items: {
								[ SITE_ID ]: {
									ID: SITE_ID,
									URL: `https://${ SITE_DOMAIN }`,
									slug: SITE_DOMAIN,
								},
							},
						},
					},
				}
			);

			const description = await screen.findByText(
				( _content, element ) => element?.textContent === expectedDescription
			);
			expect( description ).toBeVisible();
			expect( screen.getByText( SITE_DOMAIN, { selector: 'strong' } ) ).toBeVisible();
		}
	);
} );
