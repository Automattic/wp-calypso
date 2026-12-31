/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { CrossPost } from '../x-post';
import type { Post } from 'calypso/reader/data/post/cache';

vi.mock( 'calypso/blocks/user-avatar', () => ( {
	default: () => <div data-testid="user-avatar" />,
} ) );

const post: Post = {
	title: 'X-post: Test post',
	site_URL: 'https://destination.example.com',
	feed_item_ID: 200,
	global_ID: 'x-post-global-id',
	is_seen: false,
};

describe( 'CrossPost', () => {
	it( 'marks the feed item as seen on opening its source post', async () => {
		const user = userEvent.setup();
		const requestMarkAsSeen = vi.fn();
		const { container } = render(
			<CrossPost
				post={ post }
				postKey={ { feedId: 100, postId: 200 } }
				canMarkSeen
				requestMarkAsSeen={ requestMarkAsSeen }
				handleClick={ vi.fn() }
			/>
		);
		const article = container.querySelector( 'article' );

		expect( article ).not.toBeNull();
		await user.click( article! );

		expect( requestMarkAsSeen ).toHaveBeenCalledWith( {
			feedId: 100,
			feedItemIds: [ 200 ],
			globalIds: [ 'x-post-global-id' ],
		} );
	} );

	it( 'does not mark the feed item as seen when marking is not allowed', async () => {
		const user = userEvent.setup();
		const requestMarkAsSeen = vi.fn();
		const { container } = render(
			<CrossPost
				post={ post }
				postKey={ { feedId: 100, postId: 200 } }
				canMarkSeen={ false }
				requestMarkAsSeen={ requestMarkAsSeen }
				handleClick={ vi.fn() }
			/>
		);

		await user.click( container.querySelector( 'article' )! );

		expect( requestMarkAsSeen ).not.toHaveBeenCalled();
	} );

	it( 'renders the unread styling when isUnread is true', () => {
		const { container } = render(
			<CrossPost
				post={ post }
				postKey={ { feedId: 100, postId: 200 } }
				canMarkSeen={ false }
				isUnread
				requestMarkAsSeen={ vi.fn() }
				handleClick={ vi.fn() }
			/>
		);

		expect( container.querySelector( 'article' ) ).toHaveClass( 'is-unread' );
	} );

	it( 'omits the unread styling when isUnread is false', () => {
		const { container } = render(
			<CrossPost
				post={ { ...post, is_seen: true } }
				postKey={ { feedId: 100, postId: 200 } }
				canMarkSeen
				isUnread={ false }
				requestMarkAsSeen={ vi.fn() }
				handleClick={ vi.fn() }
			/>
		);

		expect( container.querySelector( 'article' ) ).not.toHaveClass( 'is-unread' );
	} );

	it.each( [
		{ view: 'compact', name: 'Test post (opens in a new tab)' },
		{ view: 'summary', name: 'Test post' },
	] )( 'names the title link "$name" in the $view view', ( { view, name } ) => {
		render(
			<CrossPost
				post={ { ...post, URL: 'https://destination.example.com/post' } }
				postKey={ { feedId: 100, postId: 200 } }
				view={ view }
				canMarkSeen={ false }
				requestMarkAsSeen={ vi.fn() }
				handleClick={ vi.fn() }
			/>
		);

		expect( screen.getByRole( 'link', { name } ) ).toHaveAttribute( 'target', '_blank' );
	} );
} );
