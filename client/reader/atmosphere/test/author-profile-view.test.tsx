/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { type Mock, vi } from 'vitest';
import * as analytics from 'calypso/state/reader/analytics/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { AuthorProfileView } from '../author-profile-view';
import type React from 'react';

vi.mock( 'calypso/reader/components/reader-main', () => ( {
	default: function ReaderMain( { children }: { children: React.ReactNode } ) {
		return <div>{ children }</div>;
	},
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( {
	default: ( { title }: { title: string } ) => (
		<div data-testid="document-head-title">{ title }</div>
	),
} ) );

vi.mock( '@automattic/calypso-router', () => {
	const mockPage: Mock & { replace: Mock } = Object.assign( vi.fn(), {
		replace: vi.fn(),
	} );
	return { __esModule: true, default: mockPage };
} );

// NavTabs (used by AuthorProfileTabs inside AuthorProfilePanel) relies on
// IntersectionObserver, which jsdom does not provide.
beforeAll( () => {
	global.IntersectionObserver = class IntersectionObserver {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as unknown as typeof global.IntersectionObserver;
} );

afterAll( () => {
	// @ts-expect-error -- cleaning up the stub
	delete global.IntersectionObserver;
} );

beforeEach( () => {
	// recordReaderTracksEvent is a thunk that reads the follows query cache.
	// Replace it with a no-op action creator so dispatch() doesn't throw,
	// while still letting spies observe call-site arguments.
	vi.spyOn( analytics, 'recordReaderTracksEvent' ).mockImplementation(
		() => ( { type: '@@TEST/NOOP' } ) as never
	);
} );

afterEach( () => {
	nock.cleanAll();
	vi.restoreAllMocks();
	( page as unknown as Mock ).mockClear();
	( page.replace as Mock ).mockClear();
} );

describe( 'AuthorProfileView', () => {
	it( 'shows a loading status while connections are pending', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.delay( 100 )
			.reply( 200, { connections: [] } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="alice.bsky.social" /> );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent( /loading/i );
		// Wait for the delayed response so it can't outlive the test.
		await waitFor( () => expect( page.replace ).toHaveBeenCalledWith( '/reader/atmosphere' ) );
	} );

	it( 'redirects to /reader/atmosphere when the connection is missing', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.reply( 200, { connections: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social' )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social/feed' )
			.reply( 200, { items: [], cursor: null } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="alice.bsky.social" /> );

		await waitFor( () => expect( page.replace ).toHaveBeenCalledWith( '/reader/atmosphere' ) );
	} );

	it( 'renders AuthorProfilePanel when the connection resolves', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.reply( 200, {
				connections: [
					{
						id: 42,
						did: 'did:plc:viewer',
						handle: 'viewer.bsky.social',
						display_name: 'Viewer',
						avatar: null,
					},
				],
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social' )
			.reply( 200, {
				did: 'did:plc:abc',
				handle: 'alice.bsky.social',
				display_name: 'Alice',
				description: '',
				description_html: '',
				avatar: null,
				banner: null,
				bluesky_url: 'https://bsky.app/profile/alice.bsky.social',
				counts: { followers: 0, follows: 0, posts: 0 },
				viewer: { following: null, following_rkey: null, followed_by: false },
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social/feed' )
			.reply( 200, { items: [], cursor: null } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="alice.bsky.social" /> );

		expect( await screen.findByRole( 'heading', { level: 2, name: 'Alice' } ) ).toBeVisible();
	} );

	it( 'seeds the compose FAB with @handle when the actor is a handle', async () => {
		const user = userEvent.setup();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.reply( 200, {
				connections: [
					{
						id: 42,
						did: 'did:plc:viewer',
						handle: 'viewer.bsky.social',
						display_name: 'Viewer',
						avatar: null,
					},
				],
			} );
		// Delay the profile query so the FAB sees `profile.data === undefined`
		// at click time and exercises the URL-actor fallback.
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social' )
			.delay( 5000 )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social/feed' )
			.delay( 5000 )
			.reply( 200, { items: [], cursor: null } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="alice.bsky.social" /> );

		const fab = await screen.findByRole( 'button', { name: /compose/i } );
		await user.click( fab );

		expect( screen.getByRole( 'textbox' ) ).toHaveValue( '@alice.bsky.social ' );
	} );

	it( 'opens the compose FAB empty when the actor is a DID and the profile is still loading', async () => {
		const user = userEvent.setup();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.reply( 200, {
				connections: [
					{
						id: 42,
						did: 'did:plc:viewer',
						handle: 'viewer.bsky.social',
						display_name: 'Viewer',
						avatar: null,
					},
				],
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/did%3Aplc%3Aabc' )
			.delay( 5000 )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/did%3Aplc%3Aabc/feed' )
			.delay( 5000 )
			.reply( 200, { items: [], cursor: null } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="did:plc:abc" /> );

		const fab = await screen.findByRole( 'button', { name: /compose/i } );
		await user.click( fab );

		// DID actor should NOT flash through to the textarea.
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( '' );
	} );

	it( 'renders the back-to-timeline button above the panel', async () => {
		const user = userEvent.setup();
		// Force history.length === 1 so BackButton routes via page() instead of history.back().
		vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 1 );

		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.reply( 200, {
				connections: [
					{
						id: 42,
						did: 'did:plc:viewer',
						handle: 'viewer.bsky.social',
						display_name: 'Viewer',
						avatar: null,
					},
				],
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social' )
			.reply( 200, {
				did: 'did:plc:abc',
				handle: 'alice.bsky.social',
				display_name: 'Alice',
				description: '',
				description_html: '',
				avatar: null,
				banner: null,
				bluesky_url: 'https://bsky.app/profile/alice.bsky.social',
				counts: { followers: 0, follows: 0, posts: 0 },
				viewer: { following: null, following_rkey: null, followed_by: false },
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social/feed' )
			.reply( 200, { items: [], cursor: null } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="alice.bsky.social" /> );

		await screen.findByRole( 'heading', { level: 2, name: 'Alice' } );
		const backButtons = screen.getAllByRole( 'button', { name: /back/i } );
		expect( backButtons ).toHaveLength( 1 );
		await user.click( backButtons[ 0 ] );
		expect( page as unknown as Mock ).toHaveBeenCalledWith( '/reader/atmosphere/42/timeline' );
		expect( analytics.recordReaderTracksEvent ).toHaveBeenCalledWith(
			'calypso_reader_atmosphere_profile_back_to_timeline_clicked',
			{ connection_id: 42, actor: 'alice.bsky.social' }
		);
	} );

	it.each( [
		[ 'Bluesky', 'morel.us-east.host.bsky.network' ],
		[ 'ATmosphere', 'pds.example.com' ],
	] )( 'names %s in the browser title for the PDS host %s', async ( network, pdsHostname ) => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections' )
			.reply( 200, {
				connections: [
					{
						id: 42,
						did: 'did:plc:viewer',
						handle: 'viewer.bsky.social',
						display_name: 'Viewer',
						avatar: null,
						pds_hostname: pdsHostname,
					},
				],
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social' )
			.reply( 200, {
				did: 'did:plc:abc',
				handle: 'alice.bsky.social',
				display_name: 'Alice',
				description: '',
				description_html: '',
				avatar: null,
				banner: null,
				bluesky_url: 'https://bsky.app/profile/alice.bsky.social',
				counts: { followers: 0, follows: 0, posts: 0 },
				viewer: { following: null, following_rkey: null, followed_by: false },
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/reader/atmosphere/connections/42/profile/alice.bsky.social/feed' )
			.reply( 200, { items: [], cursor: null } );

		renderWithProvider( <AuthorProfileView connectionId={ 42 } actor="alice.bsky.social" /> );

		await waitFor( () =>
			expect( screen.getByTestId( 'document-head-title' ) ).toHaveTextContent(
				`alice.bsky.social ‹ ${ network } ‹ Reader`
			)
		);
		expect( await screen.findByRole( 'heading', { level: 2, name: 'Alice' } ) ).toBeVisible();
	} );
} );
