/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { syncPostCache } from 'calypso/reader/data/post/cache';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { FeedSidebarAuthors } from '../authors';

vi.mock( 'calypso/state/analytics/actions', async () => {
	const actual = await vi.importActual< typeof import( 'calypso/state/analytics/actions' ) >(
		'calypso/state/analytics/actions'
	);
	return {
		...actual,
		recordTracksEvent: vi.fn( actual.recordTracksEvent ),
	};
} );

const alice = {
	ID: 11,
	name: 'Alice',
	wpcom_login: 'alice',
	avatar_URL: 'https://example.com/alice.png',
};

const blogPost = ( id: number, author: Record< string, unknown > ) => ( {
	ID: id,
	site_ID: 100,
	global_ID: `global-${ id }`,
	title: `Post ${ id }`,
	author,
} );

const keyFor = ( id: number ) => ( { blogId: 100, postId: id } );

const renderAuthors = (
	posts: Array< ReturnType< typeof blogPost > >,
	streamItems: Array< Record< string, unknown > >
) => {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	syncPostCache( queryClient, posts );
	return renderWithProvider( <FeedSidebarAuthors streamItems={ streamItems } />, {
		queryClient,
	} );
};

describe( 'FeedSidebarAuthors', () => {
	it( 'lists each WordPress.com author of the loaded posts once, linking to their Reader profile', () => {
		renderAuthors(
			[
				blogPost( 1, alice ),
				blogPost( 2, { ID: 0, name: 'Outside Writer', URL: 'https://example.org' } ),
				blogPost( 3, alice ),
			],
			[ keyFor( 1 ), keyFor( 2 ), { isPromptBlock: true, index: 0 }, keyFor( 3 ) ]
		);

		expect( screen.getByRole( 'heading', { name: 'Authors' } ) ).toBeVisible();
		expect( screen.getAllByText( 'Alice' ) ).toHaveLength( 1 );
		const aliceLinks = screen.getAllByRole( 'link', { name: 'Alice' } );
		expect( aliceLinks.length ).toBeGreaterThan( 0 );
		aliceLinks.forEach( ( link ) =>
			expect( link ).toHaveAttribute( 'href', '/reader/users/alice' )
		);
		expect( screen.getByText( 'Alice' ).closest( 'a' ) ).toHaveAttribute(
			'href',
			'/reader/users/alice'
		);
		expect( screen.getByText( '@alice' ) ).toBeVisible();
		expect( screen.getByText( '@alice' ) ).toHaveAttribute( 'dir', 'ltr' );
		expect( screen.queryByText( 'Outside Writer' ) ).not.toBeInTheDocument();
	} );

	it( 'renders nothing when no loaded post has a WordPress.com author', () => {
		renderAuthors(
			[
				blogPost( 1, { ID: 0, name: 'Outside Writer', URL: 'https://example.org' } ),
				blogPost( 2, { ID: 0, name: 'Another Writer' } ),
			],
			[ keyFor( 1 ), keyFor( 2 ) ]
		);

		expect( screen.queryByRole( 'heading', { name: 'Authors' } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Outside Writer' ) ).not.toBeInTheDocument();
	} );

	it( 'only lists authors from the 20 newest loaded posts', () => {
		const posts = Array.from( { length: 21 }, ( _, i ) => blogPost( i + 1, alice ) );
		posts[ 20 ] = blogPost( 21, { ID: 22, name: 'Bob', wpcom_login: 'bob' } );
		renderAuthors( posts, [
			{ isPromptBlock: true, index: 0 },
			...posts.map( ( post ) => keyFor( post.ID ) ),
		] );

		expect( screen.getByText( 'Alice' ) ).toBeVisible();
		expect( screen.queryByText( 'Bob' ) ).not.toBeInTheDocument();
	} );

	it( 'records a click on an author name as coming from the list', async () => {
		const user = userEvent.setup();
		renderAuthors( [ blogPost( 1, alice ) ], [ keyFor( 1 ) ] );

		const nameLink = screen.getByText( 'Alice' );
		nameLink.addEventListener( 'click', ( event ) => event.preventDefault() );
		await user.click( nameLink );

		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_reader_author_link_clicked',
			expect.objectContaining( { source: 'sidebar_authors' } )
		);
	} );
} );
