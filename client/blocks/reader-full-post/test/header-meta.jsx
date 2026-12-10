/**
 * @vitest-environment jsdom
 */
import { readFeedQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import UserAvatar from 'calypso/blocks/user-avatar';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderFullPostHeaderMeta from '../header-meta';

vi.mock( '@automattic/components', () => ( {
	TimeSince: () => null,
} ) );

vi.mock( 'calypso/blocks/user-avatar', () => ( { default: vi.fn( () => null ) } ) );

vi.mock( 'calypso/reader/components/achievements/author-achievement-badges', () => ( {
	AuthorAchievementBadges: () => null,
} ) );

const renderHeaderMeta = ( { post, author, siteName, feedId = 123, siteId, feed } = {} ) => {
	const queryClient = new QueryClient();
	if ( feed ) {
		queryClient.setQueryData( readFeedQuery( feedId ).queryKey, feed );
	}
	return renderWithProvider(
		<ReaderFullPostHeaderMeta
			post={ post }
			author={ author }
			siteName={ siteName }
			feedId={ feedId }
			siteId={ siteId }
		/>,
		{ queryClient }
	);
};

describe( 'ReaderFullPostHeaderMeta avatar fallback', () => {
	const testAuthor = { name: 'Test Author', avatar_URL: 'https://example.com/author-avatar.png' };

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'keeps author avatar when one already exists', () => {
		renderHeaderMeta( {
			author: testAuthor,
			post: { is_external: true },
			feed: { feed_ID: 123, blog_ID: 0, site_icon: 'https://example.com/site-icon.png' },
		} );

		const avatarProps = UserAvatar.mock.calls[ 0 ][ 0 ];
		expect( avatarProps.user.avatar_URL ).toBe( 'https://example.com/author-avatar.png' );
	} );

	it( 'uses feed site_icon when author avatar is missing for external posts', () => {
		renderHeaderMeta( {
			post: { is_external: true },
			author: { ...testAuthor, avatar_URL: undefined },
			feed: {
				feed_ID: 123,
				blog_ID: 0,
				site_icon: 'https://example.com/site-icon.png',
				image: 'https://example.com/feed-image.png',
			},
		} );

		const avatarProps = UserAvatar.mock.calls[ 0 ][ 0 ];
		expect( avatarProps.user.avatar_URL ).toBe( 'https://example.com/site-icon.png' );
	} );

	it( 'falls back to feed image when feed site_icon is unavailable', () => {
		renderHeaderMeta( {
			post: { is_external: true },
			author: { ...testAuthor, avatar_URL: undefined },
			feed: { feed_ID: 123, blog_ID: 0, image: 'https://example.com/feed-image.png' },
		} );

		const avatarProps = UserAvatar.mock.calls[ 0 ][ 0 ];
		expect( avatarProps.user.avatar_URL ).toBe( 'https://example.com/feed-image.png' );
	} );
} );

describe( 'ReaderFullPostHeaderMeta author and site names', () => {
	const post = { site_URL: 'https://janedoe.blog', date: '2026-12-01T00:00:00Z' };

	it( 'links the author to their profile and labels the site link with its domain when names match', () => {
		renderHeaderMeta( {
			post,
			author: { name: 'Jane Doe', wpcom_login: 'janedoe' },
			siteName: 'Jane Doe',
			siteId: 2,
		} );

		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/users/janedoe'
		);
		expect( screen.getByRole( 'link', { name: 'janedoe.blog' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/123'
		);
		expect( screen.getByText( '•' ) ).toBeVisible();
	} );

	it( 'shows only the site name when names match and the author has no Reader profile', () => {
		renderHeaderMeta( {
			post,
			author: { name: 'Jane Doe', URL: 'https://janedoe.blog' },
			siteName: 'Jane Doe',
			siteId: 2,
		} );

		expect( screen.getAllByRole( 'link' ) ).toHaveLength( 1 );
		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/123'
		);
		expect( screen.queryByText( 'janedoe.blog' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( '•' ) ).not.toBeInTheDocument();
	} );

	it( 'shows only the site name when names match and the site has no URL', () => {
		renderHeaderMeta( {
			post: { date: post.date },
			author: { name: 'Jane Doe', wpcom_login: 'janedoe' },
			siteName: 'Jane Doe',
			siteId: 2,
		} );

		expect( screen.getAllByRole( 'link' ) ).toHaveLength( 1 );
		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/123'
		);
		expect( screen.queryByText( '•' ) ).not.toBeInTheDocument();
	} );

	it( 'shows only the site name when names match and the author name is blocklisted', () => {
		renderHeaderMeta( {
			post,
			author: { name: 'admin', wpcom_login: 'someuser' },
			siteName: 'Admin',
			siteId: 2,
		} );

		expect( screen.getAllByRole( 'link' ) ).toHaveLength( 1 );
		expect( screen.getByRole( 'link', { name: 'Admin' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/123'
		);
		expect( screen.queryByText( 'janedoe.blog' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( '•' ) ).not.toBeInTheDocument();
	} );

	it( 'shows only the site name when names match and the name is the site domain', () => {
		renderHeaderMeta( {
			post,
			author: { name: 'janedoe.blog', wpcom_login: 'janedoe' },
			siteName: 'janedoe.blog',
			siteId: 2,
		} );

		expect( screen.getAllByRole( 'link' ) ).toHaveLength( 1 );
		expect( screen.getByRole( 'link', { name: 'janedoe.blog' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/123'
		);
		expect( screen.queryByText( '•' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps the site name when names differ', () => {
		renderHeaderMeta( {
			post,
			author: { name: 'Jane', wpcom_login: 'janedoe' },
			siteName: 'Jane Doe',
			siteId: 2,
		} );

		expect( screen.getByRole( 'link', { name: 'Jane' } ) ).toHaveAttribute(
			'href',
			'/reader/users/janedoe'
		);
		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/123'
		);
		expect( screen.queryByText( 'janedoe.blog' ) ).not.toBeInTheDocument();
	} );
} );
