/**
 * @vitest-environment jsdom
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import repliesCache from '../../../panel/comment-replies-cache';
import { init as initWpcom, wpcom } from '../../../panel/rest-client/wpcom';
import { store } from '../../../panel/state';
import actions from '../../../panel/state/actions';
import { renderWithProvider } from '../../../testing-library';
import { AppProvider, NoteOpenContext } from '../../context';
import CommentReplyInput from '../comment-reply-input';

vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		get req() {
			return wpcom().req;
		},
	},
} ) );

vi.mock( '../../../panel/helpers/log-error', () => ( { reportRequestError: vi.fn() } ) );

const note = {
	id: 1,
	type: 'comment',
	meta: { ids: { site: 10, comment: 20, post: 30 } },
} as never;

describe( 'CommentReplyInput', () => {
	const reply = vi.fn();

	const renderReplyInput = () =>
		renderWithProvider(
			<AppProvider client={ null } locale="en">
				<CommentReplyInput note={ note } defaultValue="Reply to Jane" />
				<button>Elsewhere on the page</button>
			</AppProvider>
		);

	beforeEach( () => {
		reply.mockClear();
		window.localStorage.clear();
		initWpcom( {
			req: {
				post: reply,
				get: vi.fn(),
			},
		} );
	} );

	const enableShortcuts = () =>
		act( () => {
			store.dispatch( actions.ui.enableKeyboardShortcuts() );
		} );

	it.each( [
		[ 'r', 'r' ],
		[ 'Shift+R', '{Shift>}R{/Shift}' ],
	] )( 'goes to the reply box on %s', async ( _key, keys ) => {
		const user = userEvent.setup();
		renderReplyInput();
		enableShortcuts();

		await user.keyboard( keys );

		expect( screen.getByPlaceholderText( 'Reply to Jane' ) ).toHaveFocus();
		expect( screen.getByPlaceholderText( 'Reply to Jane' ) ).toHaveValue( '' );
	} );

	it( 'leaves the focus where it is on Ctrl+R, or with the shortcuts off', async () => {
		const user = userEvent.setup();
		renderReplyInput();

		await user.keyboard( 'r' );
		enableShortcuts();
		await user.keyboard( '{Control>}r{/Control}' );

		expect( screen.getByPlaceholderText( 'Reply to Jane' ) ).not.toHaveFocus();
	} );

	it( 'leaves the focus where it is on r once its note has closed', async () => {
		const user = userEvent.setup();
		renderWithProvider(
			<AppProvider client={ null } locale="en">
				<NoteOpenContext.Provider value={ false }>
					<CommentReplyInput note={ note } defaultValue="Reply to Jane" />
				</NoteOpenContext.Provider>
			</AppProvider>
		);
		enableShortcuts();

		await user.keyboard( 'r' );

		expect( screen.getByPlaceholderText( 'Reply to Jane' ) ).not.toHaveFocus();
	} );

	it.each( [
		[ 'Ctrl', '{Control>}{Enter}{/Control}' ],
		[ 'Cmd', '{Meta>}{Enter}{/Meta}' ],
	] )( 'posts the reply on %s+Enter from the reply box', async ( _modifier, keys ) => {
		const user = userEvent.setup();
		renderReplyInput();

		await user.type( screen.getByPlaceholderText( 'Reply to Jane' ), 'Thank you' );
		await user.keyboard( keys );

		expect( reply ).toHaveBeenCalledTimes( 1 );
		expect( reply ).toHaveBeenCalledWith( '/sites/10/comments/20/replies/new', null, {
			content: 'Thank you',
		} );
	} );

	it( 'blocks duplicate submissions after reopening and stops retries from the closed input', async () => {
		vi.useFakeTimers();
		try {
			reply.mockRejectedValueOnce( new Error( 'Offline' ) ).mockResolvedValue( {} );
			const { unmount } = renderReplyInput();
			fireEvent.change( screen.getByRole( 'textbox' ), { target: { value: 'Original' } } );
			fireEvent.click( screen.getByRole( 'button', { name: 'Submit reply' } ) );
			await act( async () => vi.advanceTimersByTimeAsync( 1 ) );
			unmount();

			renderReplyInput();
			const input = screen.getByRole( 'textbox' );
			fireEvent.keyDown( input, { key: 'Enter', ctrlKey: true } );
			fireEvent.change( input, { target: { value: 'New draft' } } );
			await act( async () => vi.advanceTimersByTimeAsync( 2001 ) );

			expect( reply ).toHaveBeenCalledTimes( 1 );
			expect( repliesCache.getItem( 'reply_1' )[ 0 ] ).toBe( 'New draft' );
			fireEvent.click( screen.getByRole( 'button', { name: 'Submit reply' } ) );
			await act( async () => vi.advanceTimersByTimeAsync( 1 ) );
			expect( reply ).toHaveBeenCalledTimes( 2 );
			expect( input ).toHaveValue( '' );
		} finally {
			reply.mockReset();
			vi.useRealTimers();
		}
	} );

	it( 'preserves a newer draft when an earlier reply succeeds after reopening', async () => {
		let finish!: () => void;
		reply.mockReturnValueOnce(
			new Promise< void >( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { unmount } = renderReplyInput();
		fireEvent.change( screen.getByRole( 'textbox' ), { target: { value: 'Original' } } );
		fireEvent.click( screen.getByRole( 'button', { name: 'Submit reply' } ) );
		await waitFor( () => expect( reply ).toHaveBeenCalledTimes( 1 ) );
		unmount();

		renderReplyInput();
		fireEvent.change( screen.getByRole( 'textbox' ), { target: { value: 'New draft' } } );
		await act( async () => finish() );

		expect( repliesCache.getItem( 'reply_1' )?.[ 0 ] ).toBe( 'New draft' );
	} );

	it( 'keeps the draft after retries fail and clears it only after a successful resubmission', async () => {
		vi.useFakeTimers();
		try {
			const draft = 'Thanks for your help';
			reply.mockRejectedValue( new Error( 'Offline' ) );
			renderReplyInput();
			const input = screen.getByPlaceholderText( 'Reply to Jane' );
			fireEvent.change( input, { target: { value: draft } } );
			const submit = screen.getByRole( 'button', { name: 'Submit reply' } );
			fireEvent.click( submit );
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 12001 );
			} );
			expect( reply ).toHaveBeenCalledTimes( 4 );
			expect( input ).toHaveValue( draft );
			expect( repliesCache.getItem( 'reply_1' )[ 0 ] ).toBe( draft );
			reply.mockResolvedValue( {} );
			fireEvent.click( submit );
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 1 );
			} );
			expect( reply ).toHaveBeenCalledTimes( 5 );
			expect( reply ).toHaveBeenLastCalledWith( '/sites/10/comments/20/replies/new', null, {
				content: draft,
			} );
			expect( input ).toHaveValue( '' );
			expect( repliesCache.getItem( 'reply_1' ) ).toBeNull();
		} finally {
			reply.mockReset();
			vi.useRealTimers();
		}
	} );

	it( 'posts the reply on Ctrl+Enter from the submit button', async () => {
		const user = userEvent.setup();
		renderReplyInput();

		await user.type( screen.getByPlaceholderText( 'Reply to Jane' ), 'Thank you' );
		screen.getByRole( 'button', { name: 'Submit reply' } ).focus();
		await user.keyboard( '{Control>}{Enter}{/Control}' );

		expect( reply ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not post a typed reply on Ctrl+Enter pressed elsewhere on the page', async () => {
		const user = userEvent.setup();
		renderReplyInput();

		await user.type( screen.getByPlaceholderText( 'Reply to Jane' ), 'Thank you' );
		await user.click( screen.getByRole( 'button', { name: 'Elsewhere on the page' } ) );
		await user.keyboard( '{Control>}{Enter}{/Control}' );
		await user.keyboard( '{Meta>}{Enter}{/Meta}' );

		expect( reply ).not.toHaveBeenCalled();
	} );

	it( 'does not post a restored draft on Ctrl+Enter pressed elsewhere on the page', async () => {
		const user = userEvent.setup();
		repliesCache.setItem( 'reply_1', [ 'A draft from earlier', Date.now() ] );
		renderReplyInput();

		expect( screen.getByDisplayValue( 'A draft from earlier' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Elsewhere on the page' } ) );
		await user.keyboard( '{Control>}{Enter}{/Control}' );

		expect( reply ).not.toHaveBeenCalled();
	} );

	describe( 'pasting', () => {
		const linked = '<a href="https://t.example/p1">this thread</a>';
		const pasteLinks = ( textarea: HTMLElement ) =>
			fireEvent.paste( textarea, {
				clipboardData: {
					getData: ( type: string ) =>
						( {
							'text/plain': 'this thread',
							'text/html': '<a href="https://t.example/p1">this thread</a>',
						} )[ type ] ?? '',
				},
			} );

		it( 'keeps the links, saves the draft and posts them', async () => {
			const user = userEvent.setup();
			renderReplyInput();
			const textarea = screen.getByPlaceholderText< HTMLTextAreaElement >( 'Reply to Jane' );

			await user.type( textarea, 'See ' );
			expect( pasteLinks( textarea ) ).toBe( false );

			expect( textarea ).toHaveValue( `See ${ linked }` );
			await waitFor( () => expect( textarea.selectionStart ).toBe( `See ${ linked }`.length ) );
			expect( repliesCache.getItem( 'reply_1' )[ 0 ] ).toBe( `See ${ linked }` );

			await user.keyboard( '{Control>}{Enter}{/Control}' );
			expect( reply ).toHaveBeenCalledWith( '/sites/10/comments/20/replies/new', null, {
				content: `See ${ linked }`,
			} );
		} );

		it( 'keeps the links in a comment on a post', async () => {
			const add = vi.fn();
			initWpcom( {
				req: { post: add, get: async () => ( { suggestions: [] } ) },
			} );
			const user = userEvent.setup();
			renderWithProvider(
				<AppProvider client={ null } locale="en">
					<CommentReplyInput
						note={ { id: 2, type: 'mention', meta: { ids: { site: 10, post: 30 } } } as never }
						defaultValue="Reply to Jane"
					/>
				</AppProvider>
			);
			const textarea = screen.getByPlaceholderText( 'Reply to Jane' );

			await user.click( textarea );
			pasteLinks( textarea );
			await user.keyboard( '{Control>}{Enter}{/Control}' );

			expect( add ).toHaveBeenCalledWith( '/sites/10/posts/30/replies/new', null, {
				content: linked,
			} );
		} );

		it( 'replaces a selection in the middle and puts the caret after the paste', async () => {
			const user = userEvent.setup();
			renderReplyInput();
			const textarea = screen.getByPlaceholderText< HTMLTextAreaElement >( 'Reply to Jane' );

			await user.type( textarea, 'See X today' );
			textarea.setSelectionRange( 4, 5 );
			pasteLinks( textarea );

			expect( textarea ).toHaveValue( `See ${ linked } today` );
			await waitFor( () => {
				expect( textarea.selectionStart ).toBe( `See ${ linked }`.length );
				expect( textarea.selectionEnd ).toBe( `See ${ linked }`.length );
			} );
		} );

		it( 'inserts through the browser text editing when it is there', async () => {
			const user = userEvent.setup();
			renderReplyInput();
			const textarea = screen.getByPlaceholderText< HTMLTextAreaElement >( 'Reply to Jane' );
			await user.type( textarea, 'See ' );

			const execCommand = vi.fn( ( _command: string, _ui: boolean, text: string ) => {
				const { value, selectionStart, selectionEnd } = textarea;
				const next = value.slice( 0, selectionStart ) + text + value.slice( selectionEnd );
				Object.getOwnPropertyDescriptor( HTMLTextAreaElement.prototype, 'value' )?.set?.call(
					textarea,
					next
				);
				textarea.dispatchEvent( new Event( 'input', { bubbles: true } ) );
				return true;
			} );
			document.execCommand = execCommand;

			try {
				pasteLinks( textarea );
			} finally {
				Reflect.deleteProperty( document, 'execCommand' );
			}

			expect( execCommand ).toHaveBeenCalledWith( 'insertText', false, linked );
			expect( textarea ).toHaveValue( `See ${ linked }` );
			expect( repliesCache.getItem( 'reply_1' )[ 0 ] ).toBe( `See ${ linked }` );
		} );

		it( 'does not let an open mention suggestion eat into a pasted link', async () => {
			const user = userEvent.setup();
			renderReplyInput();
			act( () => {
				store.dispatch(
					actions.suggestions.storeSuggestions( 10, [
						{ ID: 1, user_login: 'alice', display_name: 'Alice', name: 'alice' },
					] )
				);
			} );
			const textarea = screen.getByPlaceholderText< HTMLTextAreaElement >( 'Reply to Jane' );

			await user.type( textarea, 'hi @al' );
			expect( screen.getByRole( 'listitem' ) ).toBeVisible();
			// A paste from the context menu: no key is released afterwards.
			pasteLinks( textarea );
			await user.click( screen.getByRole( 'listitem' ) );

			expect( textarea ).toHaveValue( `hi @al${ linked }` );
		} );

		it( 'does not use an open suggestion for a mention the paste added', async () => {
			const user = userEvent.setup();
			renderReplyInput();
			act( () => {
				store.dispatch(
					actions.suggestions.storeSuggestions( 10, [
						{ ID: 1, user_login: 'alice', display_name: 'Alice', name: 'alice' },
					] )
				);
			} );
			const textarea = screen.getByPlaceholderText< HTMLTextAreaElement >( 'Reply to Jane' );

			await user.type( textarea, 'hi @al' );
			fireEvent.paste( textarea, {
				clipboardData: {
					getData: ( type: string ) =>
						( {
							'text/plain': 'this thread @bob',
							'text/html': '<a href="https://t.example/p1">this thread</a> @bob',
						} )[ type ] ?? '',
				},
			} );
			await user.click( screen.getByRole( 'listitem' ) );

			expect( textarea ).toHaveValue( `hi @al${ linked } @bob` );
			expect( screen.queryByRole( 'listitem' ) ).not.toBeInTheDocument();
		} );

		it( 'leaves a paste without links to the browser', () => {
			renderReplyInput();
			const textarea = screen.getByPlaceholderText( 'Reply to Jane' );

			const notCancelled = fireEvent.paste( textarea, {
				clipboardData: { getData: ( type: string ) => ( type === 'text/plain' ? 'plain' : '' ) },
			} );

			expect( notCancelled ).toBe( true );
			expect( textarea ).toHaveValue( '' );
		} );
	} );
} );
