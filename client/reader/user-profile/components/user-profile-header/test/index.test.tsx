/**
 * @vitest-environment jsdom
 */

import { ReaderUser, UserSitesResponse } from '@automattic/api-core';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { ComponentProps } from 'react';
import { vi } from 'vitest';
import UserAvatar from 'calypso/blocks/user-avatar';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import UserProfileHeader from '../index';

vi.mock( 'calypso/blocks/user-avatar', () => ( {
	default: ( { user }: { user: ComponentProps< typeof UserAvatar >[ 'user' ] } ) => (
		<div data-testid="user-avatar" data-user-id={ user?.ID }></div>
	),
} ) );

vi.mock( 'calypso/blocks/site-icon', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		SiteIcon: ( { siteId }: { siteId: number } ) => (
			<span data-testid={ `site-icon-${ siteId }` } />
		),
	} )
);

vi.mock( 'calypso/components/section-nav/tabs', () => ( {
	default: ( { children }: { children: React.ReactNode } ) => (
		<div data-testid="nav-tabs">{ children }</div>
	),
} ) );

const mockUseAchievementsVisibility = vi.fn();
vi.mock( 'calypso/reader/components/achievements/use-achievements-visibility', () => ( {
	__esModule: true,
	default: () => mockUseAchievementsVisibility(),
} ) );

const mockUseProfileTabVisibility = vi.fn();
vi.mock( 'calypso/reader/data/user-profile/use-profile-tab-visibility', () => ( {
	useProfileTabVisibility: () => mockUseProfileTabVisibility(),
} ) );

vi.mock( '@automattic/api-queries', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/api-queries' ) >(
		'@automattic/api-queries'
	) ),
	isAutomatticianQuery: () => ( {
		queryKey: [ 'me', 'is-automattician' ],
		initialData: { teams: [ { slug: 'a8c' } ] },
	} ),
} ) );

describe( 'UserProfileHeader', () => {
	const defaultUser: ReaderUser = {
		ID: 123,
		user_login: 'test_user',
		nice_name: 'nice_name',
		first_name: 'First',
		last_name: 'Last',
		display_name: 'Test User',
		avatar_URL: 'https://example.com/avatar.jpg',
		profile_URL: 'https://wordpress.com/testuser',
		description: 'This is a test user biography.',
	};

	let queryClient: QueryClient;

	beforeEach( () => {
		vi.clearAllMocks();
		mockUseAchievementsVisibility.mockReturnValue( {
			isOwnProfile: true,
			isVisible: true,
			isLoading: false,
		} );
		mockUseProfileTabVisibility.mockReturnValue( {
			isOwnProfile: false,
			showPosts: true,
			showSites: true,
			isLoading: false,
		} );
		nock.disableNetConnect();
		queryClient = new QueryClient( {
			defaultOptions: {
				queries: { retry: false },
			},
		} );
	} );

	afterEach( () => {
		nock.cleanAll();
	} );

	function renderWithClient( ui: React.ReactNode ) {
		return renderWithProvider( ui, {
			initialState: { currentUser: { id: 1 } },
			queryClient,
		} );
	}

	function nockGetUserSites( userId: number, response: UserSitesResponse ) {
		return nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/users/${ userId }/sites` )
			.query( true )
			.reply( 200, response );
	}

	test( 'should render the avatar with correct user information', () => {
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		const avatar = screen.getByTestId( 'user-avatar' );
		expect( avatar ).toBeVisible();
		expect( avatar ).toHaveAttribute( 'data-user-id', defaultUser.ID?.toString() );
	} );

	test( 'should offer the view menu on the Posts tab only', () => {
		const { unmount } = renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );
		expect( screen.getByRole( 'button', { name: 'View options' } ) ).toBeVisible();
		unmount();

		renderWithClient( <UserProfileHeader user={ defaultUser } view="lists" /> );
		expect( screen.queryByRole( 'button', { name: 'View options' } ) ).not.toBeInTheDocument();
	} );

	test( 'should render the user display name', () => {
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		const displayNameEl = screen.getByText( defaultUser.display_name ?? '' );
		expect( displayNameEl ).toBeVisible();
	} );

	test( 'should decode HTML entities in display name and bio', () => {
		const userWithEntities: ReaderUser = {
			...defaultUser,
			display_name: 'Tom &amp; Jerry',
			description: 'Coffee &amp; Code',
		};

		renderWithClient( <UserProfileHeader user={ userWithEntities } view="posts" /> );

		expect( screen.getByText( 'Tom & Jerry' ) ).toBeVisible();
		expect( screen.getByText( 'Coffee & Code' ) ).toBeVisible();
	} );

	test( 'should render top sites of the user', async () => {
		const mockSites: UserSitesResponse[ 'sites' ] = [
			{
				ID: 1,
				name: 'Site 1',
				description: '',
				feed_ID: 101,
				URL: 'https://site1.com',
				icon: { img: 'https://site1.com/icon.png' },
				is_following: false,
				last_published: '2024-01-01',
				posts_count: 10,
				subscribers_count: 50,
			},
			{
				ID: 2,
				name: 'Site 2',
				description: '',
				feed_ID: 102,
				URL: 'https://site2.com',
				icon: { img: 'https://site2.com/icon.png' },
				is_following: false,
				last_published: '2024-01-02',
				posts_count: 20,
				subscribers_count: 30,
			},
		];

		nockGetUserSites( defaultUser.ID, {
			sites: mockSites,
			total: mockSites.length,
			primary_site_id: 1,
		} )
			// Persist so that unmocked requests left in flight by earlier tests can't use up the mock.
			.persist();

		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		for ( const site of mockSites ) {
			const siteNameEl = await screen.findByText( site.name );
			expect( siteNameEl ).toBeVisible();

			const siteIcon = screen.getByTestId( `site-icon-${ site.ID }` );
			expect( siteIcon ).toBeVisible();
		}
	} );

	test( 'should render navigation tabs with Posts, Sites, Lists, and Recommended Blogs options', () => {
		mockUseAchievementsVisibility.mockReturnValue( {
			isOwnProfile: true,
			isVisible: false,
			isLoading: false,
		} );
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		const navItems = screen.getAllByRole( 'menuitem' );
		expect( navItems.length ).toBe( 4 );

		expect( screen.getByRole( 'menuitem', { name: 'Posts' } ) ).toBeVisible();
		expect( screen.getByRole( 'menuitem', { name: 'Sites' } ) ).toBeVisible();
		expect( screen.getByRole( 'menuitem', { name: 'Lists' } ) ).toBeVisible();
		expect( screen.getByRole( 'menuitem', { name: 'Recommended Blogs' } ) ).toBeVisible();
		expect( screen.queryByRole( 'menuitem', { name: 'Achievements' } ) ).not.toBeInTheDocument();
	} );

	test( 'should render Achievements tab when achievements visibility hook reports it is visible', () => {
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		const navItems = screen.getAllByRole( 'menuitem' );
		expect( navItems.length ).toBe( 5 );

		expect( screen.getByRole( 'menuitem', { name: 'Achievements' } ) ).toBeVisible();
	} );

	test( 'should render Settings tab only when viewing your own profile', () => {
		mockUseAchievementsVisibility.mockReturnValue( {
			isOwnProfile: true,
			isVisible: false,
			isLoading: false,
		} );
		mockUseProfileTabVisibility.mockReturnValue( {
			isOwnProfile: true,
			showPosts: true,
			showSites: true,
			isLoading: false,
		} );
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		expect( screen.getByRole( 'menuitem', { name: 'Settings' } ) ).toBeVisible();
	} );

	test( 'should not render Settings tab when viewing another user profile', () => {
		mockUseProfileTabVisibility.mockReturnValue( {
			isOwnProfile: false,
			showPosts: true,
			showSites: true,
			isLoading: false,
		} );
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		expect( screen.queryByRole( 'menuitem', { name: 'Settings' } ) ).not.toBeInTheDocument();
	} );

	test( 'should hide the Posts and Sites tabs when the owner has hidden them', () => {
		mockUseAchievementsVisibility.mockReturnValue( {
			isOwnProfile: false,
			isVisible: false,
			isLoading: false,
		} );
		mockUseProfileTabVisibility.mockReturnValue( {
			isOwnProfile: false,
			showPosts: false,
			showSites: false,
			isLoading: false,
		} );
		renderWithClient( <UserProfileHeader user={ defaultUser } view="lists" /> );

		expect( screen.queryByRole( 'menuitem', { name: 'Posts' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem', { name: 'Sites' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'menuitem', { name: 'Lists' } ) ).toBeVisible();
	} );

	test( 'should not render bio section when user has no bio', () => {
		const userWithNoBio: ReaderUser = { ...defaultUser, description: '' };

		renderWithClient( <UserProfileHeader user={ userWithNoBio } view="posts" /> );

		expect( screen.queryByText( /show more/i ) ).not.toBeInTheDocument();
	} );

	test( 'should render bio section when user has a bio', () => {
		const userWithBio: ReaderUser = {
			...defaultUser,
			description: 'This is my test biography that describes me as a test user.',
		};

		renderWithClient( <UserProfileHeader user={ userWithBio } view="posts" /> );

		// Bio section should be present
		const bioText = screen.getByText( userWithBio.description! );
		expect( bioText ).toBeVisible();
	} );

	test( 'should render Gravatar badge when user has profile_URL', () => {
		renderWithClient( <UserProfileHeader user={ defaultUser } view="posts" /> );

		const gravatarBadge = screen.getByRole( 'link', { name: /gravatar/i } );
		expect( gravatarBadge ).toBeVisible();
		expect( gravatarBadge ).toHaveAttribute( 'href', defaultUser.profile_URL );

		const gravatarIcon = screen.getByRole( 'img', { name: /gravatar badge./i } );
		expect( gravatarIcon ).toBeVisible();
	} );

	test( 'should not render Gravatar badge when user does not have profile_URL', () => {
		const userWithoutGravatarProfile: ReaderUser = {
			...defaultUser,
			profile_URL: '',
		};

		renderWithClient( <UserProfileHeader user={ userWithoutGravatarProfile } view="posts" /> );

		expect( screen.queryByRole( 'link', { name: /gravatar/i } ) ).not.toBeInTheDocument();
	} );

	test( 'should show "Show more" button for long bio and expand on click', async () => {
		const longBio = 'This is a very long biography that spans multiple lines. '.repeat( 10 ).trim();
		const userWithLongBio: ReaderUser = { ...defaultUser, description: longBio };

		const { rerender } = renderWithClient(
			<UserProfileHeader user={ userWithLongBio } view="posts" />
		);

		const bioDesc = screen.getByText( longBio );
		expect( bioDesc ).toBeVisible();
		expect( screen.queryByText( /show more/i ) ).not.toBeInTheDocument();

		// Mock scrollHeight to simulate overflow (needed for useLayoutEffect check)
		Object.defineProperty( bioDesc, 'scrollHeight', { value: 200, configurable: true } );
		Object.defineProperty( bioDesc, 'clientHeight', { value: 60, configurable: true } );

		// Re-render with slightly different bio to trigger useLayoutEffect
		rerender(
			<UserProfileHeader user={ { ...userWithLongBio, description: longBio + '.' } } view="posts" />
		);

		const showMoreButton = screen.getByText( /show more/i );
		expect( showMoreButton ).toBeVisible();
		expect( bioDesc ).toHaveClass( 'is-clamped' );

		await userEvent.click( showMoreButton );

		expect( bioDesc ).toHaveClass( 'is-expanded' );
		expect( screen.getByText( /show less/i ) ).toBeVisible();
	} );
} );
