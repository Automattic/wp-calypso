/**
 * @vitest-environment jsdom
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProvider } from '../../../testing-library';
import repliesCache from '../../comment-replies-cache';
import { init as initWpcom } from '../../rest-client/wpcom';
import CommentReplyInput from '../comment-reply-input';

const linked = '<a href="https://t.example/p1">this thread</a>';

const paste = ( textarea, data ) =>
	fireEvent.paste( textarea, { clipboardData: { getData: ( type ) => data[ type ] ?? '' } } );

describe( 'CommentReplyInput (legacy panel)', () => {
	const reply = vi.fn();

	beforeEach( () => {
		reply.mockClear();
		window.localStorage.clear();
		initWpcom( {
			site: () => ( { comment: () => ( { reply } ) } ),
			req: { get: vi.fn() },
		} );
	} );

	const renderReplyInput = () =>
		renderWithProvider(
			<CommentReplyInput
				note={ { id: 1, type: 'comment', meta: { ids: { site: 10, comment: 20, post: 30 } } } }
				defaultValue="Reply to Jane"
				global={ { toggleNavigation: vi.fn() } }
			/>
		);

	it( 'keeps the links from a paste, saves the draft and posts them', async () => {
		renderReplyInput();
		const textarea = screen.getByPlaceholderText( 'Reply to Jane' );

		expect(
			paste( textarea, {
				'text/plain': 'this thread',
				'text/html': '<a href="https://t.example/p1">this thread</a>',
			} )
		).toBe( false );

		expect( textarea ).toHaveValue( linked );
		await waitFor( () => expect( textarea.selectionStart ).toBe( linked.length ) );
		expect( repliesCache.getItem( 'reply_1' )[ 0 ] ).toBe( linked );

		fireEvent.click( screen.getByRole( 'button', { name: 'Submit reply' } ) );
		expect( reply ).toHaveBeenCalledWith( linked, expect.any( Function ) );
	} );

	it( 'leaves a paste without links to the browser', () => {
		renderReplyInput();
		const textarea = screen.getByPlaceholderText( 'Reply to Jane' );

		expect( paste( textarea, { 'text/plain': 'plain' } ) ).toBe( true );
		expect( textarea ).toHaveValue( '' );
	} );
} );
