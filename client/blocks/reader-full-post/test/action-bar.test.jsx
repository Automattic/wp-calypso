/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import ReaderFollowButton from 'calypso/reader/follow-button';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderFullPostActionBar from '../action-bar';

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

		it( 'comes last, after Mark as read', () => {
			renderActionBar( {
				renderMarkAsSeenButton: () => <button>Mark post as read</button>,
			} );

			const save = screen.getByTestId( 'save-button' );

			expect( save.parentElement.lastElementChild ).toBe( save );
		} );

		it( 'is hidden from a logged-out user', () => {
			renderActionBar( { loggedIn: false } );

			expect( screen.queryByTestId( 'save-button' ) ).not.toBeInTheDocument();
		} );
	} );
} );
