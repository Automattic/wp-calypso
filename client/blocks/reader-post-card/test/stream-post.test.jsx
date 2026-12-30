/**
 * @vitest-environment jsdom
 */
import { userQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { runFastRules } from 'calypso/reader/data/post/normalization';
import preferences from 'calypso/state/preferences/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderPostCard from '../index';
import { StreamPost } from '../stream-post';

const post = {
	ID: 1,
	site_ID: 2,
	site_name: 'Travel notes',
	URL: 'https://example.com/post',
	title: 'A day in the mountains',
	excerpt: 'We headed north…',
	content: '<p>We headed north.</p><p>We made it to the lake.</p>',
	content_no_html: 'We headed north. We made it to the lake.',
	date: '2026-12-01T00:00:00Z',
	discussion: { comments_open: true, comment_count: 0 },
};

function renderPost( overrides = {}, streamKey = 'following' ) {
	const user = userEvent.setup();
	const onClick = vi.fn();
	const onCommentClick = vi.fn();
	renderWithProvider(
		<ReaderPostCard
			post={ { ...post, ...overrides } }
			streamKey={ streamKey }
			onClick={ onClick }
			onCommentClick={ onCommentClick }
		/>,
		{ reducers: { preferences }, initialPath: '/reader' }
	);
	return { user, onClick, onCommentClick };
}

describe( 'Reader stream posts', () => {
	it( 'falls back to the profile photo when both site and author images are missing', async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData( userQuery( 'traveler' ).queryKey, {
			avatar_URL: 'https://example.com/traveler.jpg',
		} );
		const author = { name: 'Alex', wpcom_login: 'traveler', avatar_URL: '' };
		renderWithProvider( <ReaderPostCard post={ { ...post, author } } streamKey="following" />, {
			queryClient,
			reducers: { preferences },
			initialPath: '/reader',
		} );
		expect( await screen.findByRole( 'img', { name: 'Alex' } ) ).toHaveAttribute(
			'src',
			expect.stringContaining( 'traveler.jpg' )
		);
	} );

	it( 'reads in place and restores focus when collapsed', async () => {
		const { user, onClick } = renderPost();
		const more = screen.getByRole( 'button', { name: 'Read more' } );
		expect( screen.queryByText( 'We made it to the lake.' ) ).not.toBeInTheDocument();
		await user.click( more );
		expect( screen.getByText( 'We made it to the lake.' ) ).toBeVisible();
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Show less' } ) ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await user.click( screen.getByText( 'We made it to the lake.' ) );
		await user.click( screen.getByRole( 'button', { name: 'Show less' } ) );
		expect( screen.queryByText( 'We made it to the lake.' ) ).not.toBeInTheDocument();
		expect( more ).toHaveFocus();
		expect( more ).toHaveAttribute( 'aria-expanded', 'false' );
		expect( onClick ).not.toHaveBeenCalled();
	} );

	it.each( [
		'following',
		'following:feed-12',
		'discover:recommended',
		'discover:latest',
		'discover:dailyprompt',
		'search:design',
		'custom_recs_posts_with_images',
		'a8c',
		'p2',
		'feed:12',
		'site:20',
		'list:10',
		'tag:design',
		'saved',
		'likes',
		'user:20',
	] )( 'opens the title on the original site without leaving %s', async ( streamKey ) => {
		const { user, onClick } = renderPost( {}, streamKey );
		const title = screen.getByRole( 'link', { name: post.title } );
		expect( title ).toHaveAttribute( 'href', post.URL );
		expect( title ).toHaveAttribute( 'target', '_blank' );
		await user.click( title );
		expect( onClick ).not.toHaveBeenCalled();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'Read more' } ) );
		expect( screen.getByText( 'We made it to the lake.' ) ).toBeVisible();
		expect( onClick ).not.toHaveBeenCalled();
	} );

	it( 'falls back to Reader when the post has no original URL', async () => {
		const { user, onClick } = renderPost( { URL: undefined } );
		await user.click( screen.getByText( post.title ) );
		expect( onClick ).toHaveBeenCalledExactlyOnceWith( { ...post, URL: undefined } );
	} );

	it( 'replaces the preview image with the inline content when reading a photo post', async () => {
		const image = { src: 'https://example.com/lake.jpg', mediaType: 'image', alt: 'The lake' };
		const { user } = renderPost( {
			canonical_media: image,
			content_media: [ image ],
			content:
				'<p>We made it to the lake.</p><img alt="The lake" src="https://example.com/lake.jpg" />',
		} );
		expect( screen.getByRole( 'img', { name: 'The lake' } ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Read more' } ) );
		expect( screen.getByRole( 'img', { name: 'The lake' } ) ).toBeVisible();
		expect( screen.getByText( 'We made it to the lake.' ) ).toBeVisible();
	} );

	it( 'shows a photo once when the article uses a different path to the original file', async () => {
		const original = 'https://example.com/files/2026/12/fountain.jpg';
		const inline =
			'https://i0.wp.com/example.com/wp-content/uploads/files/2026/12/fountain.jpg?ssl=1';
		const photoPost = runFastRules( {
			...post,
			featured_image: original,
			post_thumbnail: { URL: original, width: 1058, height: 1314 },
			content: `<figure><img width="1058" height="1314" alt="Fountain" src="${ inline }" data-orig-file="${ original }" /></figure><p>${ post.content_no_html }</p>`,
		} );
		const { user } = renderPost( photoPost );
		expect( screen.getByRole( 'img', { name: 'Featured image' } ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Read more' } ) );
		expect( screen.getByRole( 'img', { name: 'Fountain' } ) ).toBeVisible();
		expect( screen.queryByRole( 'img', { name: 'Featured image' } ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'Show less' } ) );
		expect( screen.getByRole( 'img', { name: 'Featured image' } ) ).toBeVisible();
		expect( screen.queryByRole( 'img', { name: 'Fountain' } ) ).not.toBeInTheDocument();
	} );

	it( 'keeps a standalone featured image below the text when expanded', async () => {
		const { user } = renderPost( {
			featured_image: 'https://example.com/lake.jpg',
			canonical_media: { src: 'https://example.com/lake.jpg', mediaType: 'image', alt: 'The lake' },
		} );
		const image = screen.getByRole( 'img', { name: 'The lake' } );
		await user.click( screen.getByRole( 'button', { name: 'Read more' } ) );
		expect( screen.getByText( 'We made it to the lake.' ) ).toBeVisible();
		expect( image ).toBeVisible();
	} );

	it( 'plays a video independently from reading the post', async () => {
		const user = userEvent.setup();
		const onPlay = vi.fn();
		const videoPost = {
			...post,
			canonical_media: {
				mediaType: 'video',
				src: 'https://youtu.be/sqqVQSeMO-M',
				width: 640,
				height: 360,
			},
		};
		renderWithProvider( <StreamPost post={ videoPost } onPlay={ onPlay } isPlaying={ false } /> );
		await user.click( await screen.findByRole( 'img', { name: 'Play button' } ) );
		expect( onPlay ).toHaveBeenCalledOnce();
		expect( screen.getByRole( 'button', { name: 'Read more' } ) ).toHaveAttribute(
			'aria-expanded',
			'false'
		);
	} );

	it( 'respects excerpt-only posts even if the response includes content', () => {
		renderPost( { use_excerpt: true } );
		expect( screen.getByRole( 'link', { name: 'Read on site' } ) ).toHaveAttribute(
			'href',
			post.URL
		);
		expect( screen.queryByRole( 'button', { name: 'Read more' } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'We made it to the lake.' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps comments separate and omits Read more when the entire post fits', async () => {
		const { user, onCommentClick, onClick } = renderPost( { excerpt: post.content_no_html } );
		expect( screen.queryByRole( 'button', { name: 'Read more' } ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: /comment/i } ) );
		expect( onCommentClick ).toHaveBeenCalledOnce();
		expect( onClick ).not.toHaveBeenCalled();
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps editorial dates on Freshly Pressed posts', () => {
		renderPost(
			{ editorial: { displayed_on: '2026-08-11T12:00:00+00:00' } },
			'discover:freshly-pressed'
		);
		expect( screen.getByText( /Freshly Pressed on/ ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Read more' } ) ).toBeVisible();
	} );
} );
