/**
 * @vitest-environment jsdom
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import UserHovercardHeader from '../index';

vi.mock( 'calypso/state/analytics/actions', async () => {
	const actual = await vi.importActual< typeof import( 'calypso/state/analytics/actions' ) >(
		'calypso/state/analytics/actions'
	);
	return {
		...actual,
		recordTracksEvent: vi.fn( actual.recordTracksEvent ),
	};
} );

describe( 'UserHovercardHeader', () => {
	const defaultUser: ComponentProps< typeof UserHovercardHeader >[ 'user' ] = {
		ID: 1,
		user_login: 'testuser',
		display_name: 'Test User',
		first_name: 'Test',
		last_name: 'User',
		nice_name: 'testuser',
		description: 'A test user description',
		avatar_URL: 'https://gravatar.com/avatar/abc123',
		profile_URL: 'https://example.com/profile',
		primary_blog: null,
	};

	beforeEach( () => {
		vi.clearAllMocks();
		window.history.pushState( {}, '', '/' );
	} );

	afterEach( () => {
		window.history.pushState( {}, '', '/' );
	} );

	test( 'renders avatar image when avatar_URL is provided', () => {
		renderWithProvider( <UserHovercardHeader user={ defaultUser } /> );

		const img = document.querySelector( '.preloaded-image-wrapper img' );
		expect( img ).toBeVisible();
		expect( img ).toHaveAttribute( 'width', '102' );
		expect( img ).toHaveAttribute( 'height', '102' );
	} );

	test( 'renders default avatar icon when avatar_URL is not provided', () => {
		renderWithProvider( <UserHovercardHeader user={ { ...defaultUser, avatar_URL: '' } } /> );

		const svg = document.querySelector( '.user-hovercard__avatar svg' );
		expect( svg ).toBeVisible();
		expect( svg ).toHaveAttribute( 'width', '102' );
		expect( svg ).toHaveAttribute( 'height', '102' );
		expect( document.querySelector( '.preloaded-image-wrapper' ) ).not.toBeInTheDocument();
	} );

	test( 'renders display name', () => {
		renderWithProvider( <UserHovercardHeader user={ defaultUser } /> );

		expect( screen.getByRole( 'heading', { level: 4 } ) ).toHaveTextContent( 'Test User' );
	} );

	test( 'falls back to first_name + last_name when display_name is empty', () => {
		renderWithProvider( <UserHovercardHeader user={ { ...defaultUser, display_name: '' } } /> );

		expect( screen.getByRole( 'heading', { level: 4 } ) ).toHaveTextContent( 'Test User' );
	} );

	test( 'renders user description', () => {
		renderWithProvider( <UserHovercardHeader user={ defaultUser } /> );

		expect( screen.getByText( 'A test user description' ) ).toBeVisible();
	} );

	test( 'hides description when not provided', () => {
		renderWithProvider( <UserHovercardHeader user={ { ...defaultUser, description: '' } } /> );

		expect( screen.queryByText( 'A test user description' ) ).not.toBeInTheDocument();
	} );

	test( 'links avatar and name to user profile page', () => {
		renderWithProvider( <UserHovercardHeader user={ defaultUser } /> );

		const links = screen.getAllByRole( 'link' );
		links.forEach( ( link ) => {
			expect( link ).toHaveAttribute( 'href', '/reader/users/testuser' );
		} );
	} );

	test( 'tracks profile click when clicking the hovercard avatar link', async () => {
		window.history.pushState( {}, '', '/reader' );
		const user = userEvent.setup();
		renderWithProvider( <UserHovercardHeader user={ defaultUser } /> );

		const avatarLink = screen.getByRole( 'img', { name: 'Test User' } ).closest( 'a' )!;
		avatarLink.addEventListener( 'click', ( event ) => event.preventDefault() );
		await user.click( avatarLink );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_reader_user_hovercard_profile_clicked',
			expect.objectContaining( { source: 'avatar', ui_algo: 'following' } )
		);
	} );

	test( 'tracks profile click when clicking the hovercard name link', async () => {
		window.history.pushState( {}, '', '/reader/blogs/123' );
		const user = userEvent.setup();
		renderWithProvider( <UserHovercardHeader user={ defaultUser } /> );

		const nameLink = within( screen.getByRole( 'heading', { level: 4 } ) ).getByRole( 'link' );
		nameLink.addEventListener( 'click', ( event ) => event.preventDefault() );
		await user.click( nameLink );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_reader_user_hovercard_profile_clicked',
			expect.objectContaining( { source: 'name', ui_algo: 'blog_page' } )
		);
	} );

	test( 'does not set profile link when user_login is empty', () => {
		renderWithProvider( <UserHovercardHeader user={ { ...defaultUser, user_login: '' } } /> );

		expect( screen.queryAllByRole( 'link' ) ).toHaveLength( 0 );
	} );
} );
