/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import ReaderFollowButton from 'calypso/reader/follow-button';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderFullPostActionBar from '../action-bar';

let mockSavedPostsEnabled = true;
vi.mock( '@automattic/calypso-config', () => {
	const config = () => 'en';
	config.isEnabled = ( flag ) => flag === 'reader/saved-posts' && mockSavedPostsEnabled;

	return {
		__esModule: true,
		default: config,
		isEnabled: config.isEnabled,
	};
} );

vi.mock( 'calypso/reader/follow-button', () => ( { default: vi.fn( () => null ) } ) );
vi.mock( 'calypso/blocks/comment-button', () => ( { default: () => null } ) );
vi.mock( 'calypso/blocks/post-edit-button', () => ( { default: () => null } ) );
vi.mock( 'calypso/reader/like-button', () => ( { default: () => null } ) );
vi.mock( 'calypso/blocks/reader-save-button', () => ( {
	default: () => <div data-testid="save-button" />,
} ) );

const post = { ID: 1, site_ID: 100, URL: 'https://example.com/post' };

const renderActionBar = ( { loggedIn = true, ...props } = {} ) =>
	renderWithProvider(
		<ReaderFullPostActionBar post={ post } siteUrl="https://example.com" { ...props } />,
		{ initialState: { currentUser: { id: loggedIn ? 1 : null } } }
	);

describe( 'ReaderFullPostActionBar', () => {
	beforeEach( () => {
		mockSavedPostsEnabled = true;
	} );

	it( 'passes the follow callbacks to the subscribe button', () => {
		const onFollowToggle = vi.fn();
		const onFollowSuccess = vi.fn();

		renderActionBar( { onFollowToggle, onFollowSuccess } );

		expect( ReaderFollowButton ).toHaveBeenCalledWith(
			expect.objectContaining( { onFollowToggle, onFollowSuccess } ),
			undefined
		);
	} );

	it( 'shows View original as an icon with a tooltip', () => {
		renderActionBar();

		const link = screen.getByRole( 'link', { name: 'View original' } );

		expect( link ).toHaveAttribute( 'data-tooltip', 'View original' );
		expect( link ).toHaveTextContent( '' );
	} );

	describe( 'the Save button', () => {
		it( 'shows for a logged-in user', () => {
			renderActionBar();

			expect( screen.getByTestId( 'save-button' ) ).toBeVisible();
		} );

		it( 'comes after View original and Mark as read', () => {
			renderActionBar( {
				renderMarkAsSeenButton: () => <button>Mark post as read</button>,
			} );

			const save = screen.getByTestId( 'save-button' );

			for ( const action of [
				screen.getByRole( 'link', { name: 'View original' } ),
				screen.getByRole( 'button', { name: 'Mark post as read' } ),
			] ) {
				expect( action.compareDocumentPosition( save ) ).toBe( Node.DOCUMENT_POSITION_FOLLOWING );
			}
		} );

		it( 'is hidden when the saved posts feature is off', () => {
			mockSavedPostsEnabled = false;

			renderActionBar();

			expect( screen.queryByTestId( 'save-button' ) ).not.toBeInTheDocument();
		} );

		it( 'is hidden from a logged-out user', () => {
			renderActionBar( { loggedIn: false } );

			expect( screen.queryByTestId( 'save-button' ) ).not.toBeInTheDocument();
		} );

		it( 'is hidden on a post without the IDs the saved posts API needs', () => {
			renderActionBar( { post: { ...post, site_ID: undefined } } );

			expect( screen.queryByTestId( 'save-button' ) ).not.toBeInTheDocument();
		} );
	} );
} );
