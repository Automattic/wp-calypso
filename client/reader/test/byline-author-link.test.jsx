/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import ReaderFullPostHeader from 'calypso/blocks/reader-full-post/header';
import ReaderPostCard from 'calypso/blocks/reader-post-card';
import { RelatedPostCard } from 'calypso/blocks/reader-related-card';
import preferences from 'calypso/state/preferences/reducer';
import userSuggestions from 'calypso/state/user-suggestions/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( 'calypso/reader/data/site', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSite: () => ( { site: undefined } ),
} ) );
vi.mock( 'calypso/blocks/reader-post-options-menu', () => ( { default: () => null } ) );
vi.mock( 'calypso/blocks/reader-suggested-follows/dialog', () => ( { default: () => null } ) );
vi.mock( 'calypso/reader/components/achievements/author-achievement-badges', () => ( {
	AuthorAchievementBadges: () => null,
} ) );
vi.mock( 'calypso/blocks/user-avatar', () => ( { default: () => null } ) );

const author = {
	name: 'Jane Doe',
	wpcom_login: 'janedoe',
	avatar_URL: 'https://example.com/a.jpg',
};
const post = {
	ID: 10,
	title: 'Hello',
	URL: 'https://janedoe.blog/hello',
	date: '2026-12-01T00:00:00Z',
	site_name: 'Jane Doe',
	site_URL: 'https://janedoe.blog',
	feed_ID: 1,
	site_ID: 2,
	author,
	discussion: { comments_open: true, comment_count: 0 },
};
const headerProps = { post, author, siteName: post.site_name, feedId: 1, siteId: 2 };

describe( 'Author link when the author and the site have the same name', () => {
	it.each( [
		[ 'full post header', () => <ReaderFullPostHeader { ...headerProps } /> ],
		[ 'Recent header', () => <ReaderFullPostHeader { ...headerProps } layout="recent" /> ],
		[ 'related card', () => <RelatedPostCard post={ post } /> ],
		[ 'stream card', () => <ReaderPostCard post={ post } streamKey="following" /> ],
		[ 'compact card', () => <ReaderPostCard post={ post } streamKey="following" compact /> ],
	] )( 'links to the profile in the %s', ( _name, renderByline ) => {
		renderWithProvider( renderByline(), {
			reducers: { preferences, userSuggestions },
			initialPath: '/reader',
		} );

		expect( screen.getByText( 'Jane Doe', { selector: 'a' } ) ).toHaveAttribute(
			'href',
			'/reader/users/janedoe'
		);
	} );

	// On small screens the stream card hides the author unless it carries this class.
	it( 'marks the author to stay visible on small screens in the stream card', () => {
		renderWithProvider( <ReaderPostCard post={ post } streamKey="following" />, {
			reducers: { preferences, userSuggestions },
			initialPath: '/reader',
		} );

		expect( screen.getByText( 'Jane Doe', { selector: 'a' } ) ).toHaveClass( 'is-named-like-site' );
	} );

	it( 'leaves the author unmarked in the stream card when the site has another name', () => {
		renderWithProvider(
			<ReaderPostCard post={ { ...post, site_name: 'Notes from Jane' } } streamKey="following" />,
			{ reducers: { preferences, userSuggestions }, initialPath: '/reader' }
		);

		expect( screen.getByText( 'Jane Doe', { selector: 'a' } ) ).not.toHaveClass(
			'is-named-like-site'
		);
	} );
} );
