/**
 * @vitest-environment jsdom
 */

import { readShareCodeQuery, userSettingsQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useRef, useState } from 'react';
import { vi } from 'vitest';
import GlobalNotices from 'calypso/components/global-notices';
import notices from 'calypso/state/notices/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderSocialShareSelection from '../social';
import type { UserSettings } from '@automattic/api-core';

const { mockIsEnabled, mockTracksEvent } = vi.hoisted( () => ( {
	mockIsEnabled: vi.fn(),
	mockTracksEvent: vi.fn(),
} ) );

vi.mock( '@automattic/calypso-config', () => {
	const config = () => undefined;
	config.isEnabled = ( flag: string ) => mockIsEnabled( flag );
	return { __esModule: true, default: config, isEnabled: config.isEnabled };
} );

vi.mock( 'calypso/reader/stats', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/reader/stats' ) >() ),
	recordAction: vi.fn(),
	recordGaEvent: vi.fn(),
} ) );

vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: ( ...args: unknown[] ) => {
		mockTracksEvent( ...args );
		return { type: 'TEST_TRACKS_EVENT' };
	},
} ) );

const API = 'https://public-api.wordpress.com';
const reducers = { notices };

const post = {
	URL: 'https://example.wordpress.com/2026/12/a-post/',
	title: 'A post',
	ID: 22,
	site_ID: 11,
	is_external: false,
};

const signedInState = {
	currentUser: { id: 5, user: { ID: 5, primary_blog: 77 } },
	sites: { items: { 77: { ID: 77, name: 'June’s Notebook', URL: 'https://june.example' } } },
};

// Like the share button, this unmounts the menu just after it closes.
function Menu( { sharedPost = post, closeDelay = 0 } ) {
	const trigger = useRef< HTMLButtonElement >( null );
	const [ isOpen, setIsOpen ] = useState( true );
	return (
		<>
			<button ref={ trigger } onClick={ () => setIsOpen( ! isOpen ) }>
				Share
			</button>
			{ isOpen && (
				<ReaderSocialShareSelection
					post={ sharedPost }
					popoverProps={ { isVisible: true, context: trigger } }
					closeMenu={ () => setTimeout( () => setIsOpen( false ), closeDelay ) }
				/>
			) }
			<GlobalNotices />
		</>
	);
}

function renderMenu( {
	sharedPost,
	closeDelay,
	queryClient,
}: { sharedPost?: typeof post; closeDelay?: number; queryClient?: QueryClient } = {} ) {
	renderWithProvider( <Menu sharedPost={ sharedPost } closeDelay={ closeDelay } />, {
		initialState: signedInState,
		reducers,
		queryClient,
	} );
}

function mockSettings( settings: Record< string, unknown > = {} ) {
	return nock( API )
		.get( '/rest/v1.1/me/settings' )
		.query( true )
		.reply( 200, { share_invite_enabled: true, share_invite_notice_seen: true, ...settings } );
}

function sharedUrl( open: ReturnType< typeof vi.spyOn > ) {
	const intent = new URL( open.mock.calls[ 0 ][ 0 ] as string );
	return intent.searchParams.get( 'url' ) ?? intent.searchParams.get( 'u' );
}

describe( 'ReaderSocialShareSelection with share codes', () => {
	let open: ReturnType< typeof vi.spyOn >;

	beforeEach( () => {
		mockTracksEvent.mockClear();
		mockIsEnabled.mockImplementation( ( flag: string ) => flag === 'reader/share-invite' );
		open = vi.spyOn( window, 'open' ).mockImplementation( () => null );
		vi.spyOn( HTMLElement.prototype, 'offsetHeight', 'get' ).mockReturnValue( 20 );
	} );

	afterEach( () => {
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	test( 'shares the link with the share code added', async () => {
		mockSettings();
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new', { blog_id: 11, post_id: 22 } )
			.reply( 200, { code: 'Zx9_abcDEF0123456789ab' } );
		renderMenu();

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await waitFor( () => expect( nock.isDone() ).toBe( true ) );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe(
			'https://example.wordpress.com/2026/12/a-post/?share_code=Zx9_abcDEF0123456789ab'
		);
	} );

	test( 'shares the plain link when the server refuses a code', async () => {
		mockSettings();
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		renderMenu();

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await waitFor( () => expect( nock.isDone() ).toBe( true ) );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /Facebook/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'never shares a code from an earlier opening, which may have been revoked', async () => {
		mockSettings();
		const queryClient = new QueryClient();
		queryClient.setQueryData( readShareCodeQuery( 11, 22 ).queryKey, {
			code: 'Old_code0123456789abcd',
		} );
		const mint = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		renderMenu( { queryClient } );

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await waitFor( () => expect( mint.isDone() ).toBe( true ) );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'asks for no code for an external post', async () => {
		mockSettings();
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		renderMenu( { sharedPost: { ...post, is_external: true } } );

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( mint.isDone() ).toBe( false );
	} );

	test( 'shows the notice once and records that it was seen', async () => {
		mockSettings( { share_invite_notice_seen: false } );
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		const seen = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_notice_seen: true } )
			.reply( 200, { share_invite_notice_seen: true } );
		renderMenu();

		expect( await screen.findByText( 'Your shares can help people find you' ) ).toBeVisible();
		await waitFor( () => expect( seen.isDone() ).toBe( true ) );
		expect( screen.getByText( 'Your shares can help people find you' ) ).toBeVisible();
	} );

	test( 'turns showing your name off from the menu', async () => {
		mockSettings();
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		const off = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_enabled: false } )
			.reply( 200, { share_invite_enabled: false } );
		renderMenu();

		const toggle = await screen.findByRole( 'menuitem', {
			name: /Stop showing me as the sharer/,
		} );
		expect( toggle ).toHaveAccessibleDescription(
			'Your links show your public name and June’s Notebook.'
		);
		await userEvent.click( toggle );

		await waitFor( () => expect( off.isDone() ).toBe( true ) );
		expect(
			await screen.findByText( 'New links won’t include your name.', { exact: false } )
		).toBeVisible();
	} );

	test( 'says so when turning it off fails', async () => {
		mockSettings();
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		nock( API )
			.post( '/rest/v1.1/me/settings' )
			.reply( 500, { error: 'internal', message: 'Nope' } );
		renderMenu();

		await userEvent.click(
			await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } )
		);

		expect(
			await screen.findByText( 'Couldn’t change your sharing setting. Please try again.' )
		).toBeVisible();
	} );

	test( 'shares plain links as soon as the user turns it off, while the setting saves', async () => {
		mockSettings();
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.times( 2 )
			.reply( 200, { code: 'Zx9_abcDEF0123456789ab' } );
		const user = userEvent.setup();
		renderMenu();
		const toggle = await screen.findByRole( 'menuitem', {
			name: /Stop showing me as the sharer/,
		} );

		// The save fails late, and reopening the menu reads the old setting in the meantime.
		nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_enabled: false } )
			.delay( 400 )
			.reply( 500, { error: 'internal', message: 'Nope' } );
		const staleRead = mockSettings();
		await user.click( toggle );
		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		await waitFor( () => expect( staleRead.isDone() ).toBe( true ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 100 ) );

		expect( screen.getByRole( 'menuitem', { name: /^Show me as the sharer/ } ) ).toBeVisible();
		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );
		expect( sharedUrl( open ) ).toBe( post.URL );

		// Once the save fails, the switch goes back to what the server has.
		await screen.findByText( 'Couldn’t change your sharing setting. Please try again.' );
		mockSettings();
		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		expect(
			await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } )
		).toBeVisible();
	} );

	test( 'ignores a read of the old setting that ends after the save', async () => {
		mockSettings();
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.times( 2 )
			.reply( 200, { code: 'Zx9_abcDEF0123456789ab' } );
		const user = userEvent.setup();
		renderMenu();
		const toggle = await screen.findByRole( 'menuitem', {
			name: /Stop showing me as the sharer/,
		} );

		nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_enabled: false } )
			.delay( 100 )
			.reply( 200, { share_invite_enabled: false } );
		nock( API )
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.delay( 250 )
			.reply( 200, { share_invite_enabled: true, share_invite_notice_seen: true } );
		await user.click( toggle );
		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		await screen.findByText( 'New links won’t include your name.', { exact: false } );
		await new Promise( ( resolve ) => setTimeout( resolve, 400 ) );

		expect( screen.getByRole( 'menuitem', { name: /^Show me as the sharer/ } ) ).toBeVisible();
		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );
		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'asks for a new code when reopened before the last request ends', async () => {
		mockSettings();
		mockSettings();
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.delay( 200 )
			.reply( 200, { code: 'First_opening_code0000' } );
		const second = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 200, { code: 'Second_opening_code000' } );
		const user = userEvent.setup();
		renderMenu();
		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );

		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		await waitFor( () => expect( second.isDone() ).toBe( true ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 300 ) );
		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( `${ post.URL }?share_code=Second_opening_code000` );
	} );

	test( 'keeps the notice for later when sharing is already off', async () => {
		mockSettings( { share_invite_enabled: false, share_invite_notice_seen: false } );
		const seen = nock( API ).post( '/rest/v1.1/me/settings' ).reply( 200, {} );
		renderMenu();

		await screen.findByRole( 'menuitem', { name: /^Show me as the sharer/ } );
		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

		expect( screen.queryByText( 'Your shares can help people find you' ) ).not.toBeInTheDocument();
		expect( seen.isDone() ).toBe( false );
	} );

	test( 'shows the notice when sharing turns out to be on after a refresh', async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData( userSettingsQuery().queryKey, {
			share_invite_enabled: false,
			share_invite_notice_seen: false,
		} as UserSettings );
		mockSettings( { share_invite_notice_seen: false } );
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		const seen = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_notice_seen: true } )
			.reply( 200, { share_invite_notice_seen: true } );
		renderMenu( { queryClient } );

		expect( screen.getByRole( 'menuitem', { name: /^Show me as the sharer/ } ) ).toBeVisible();
		expect( await screen.findByText( 'Your shares can help people find you' ) ).toBeVisible();
		await waitFor( () => expect( seen.isDone() ).toBe( true ) );
	} );

	test( 'does not mark the notice seen when sharing turns out to be off after a refresh', async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData( userSettingsQuery().queryKey, {
			share_invite_enabled: true,
			share_invite_notice_seen: false,
		} as UserSettings );
		mockSettings( { share_invite_enabled: false, share_invite_notice_seen: false } );
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		const seen = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_notice_seen: true } )
			.reply( 200, { share_invite_notice_seen: true } );
		renderMenu( { queryClient } );

		await screen.findByRole( 'menuitem', { name: /^Show me as the sharer/ } );
		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

		expect( screen.queryByText( 'Your shares can help people find you' ) ).not.toBeInTheDocument();
		expect( seen.isDone() ).toBe( false );
	} );

	test( 'does not mark the notice seen while the menu closes after turning sharing on', async () => {
		mockSettings( { share_invite_enabled: false, share_invite_notice_seen: false } );
		nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_enabled: true } )
			.delay( 50 )
			.reply( 200, { share_invite_enabled: true } );
		const seen = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_notice_seen: true } )
			.reply( 200, { share_invite_notice_seen: true } );
		const user = userEvent.setup();
		renderMenu( { closeDelay: 20 } );

		await user.click( await screen.findByRole( 'menuitem', { name: /^Show me as the sharer/ } ) );
		await screen.findByText( 'Links you share will show your name again.' );

		expect( seen.isDone() ).toBe( false );
	} );

	test( 'records whether a copied link carries a share code', async () => {
		mockSettings( { share_invite_enabled: false } );
		const user = userEvent.setup();
		renderMenu();

		await screen.findByRole( 'menuitem', { name: /^Show me as the sharer/ } );
		await user.click( screen.getByRole( 'menuitem', { name: 'Copy link' } ) );

		expect( mockTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_reader_share_action_picked',
			{ action: 'copy_link', with_share_code: false },
			{ post }
		);
	} );

	test( 'shares the plain link without asking when the user turned it off', async () => {
		mockSettings( { share_invite_enabled: false } );
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		renderMenu();

		await screen.findByRole( 'menuitem', { name: /^Show me as the sharer/ } );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( mint.isDone() ).toBe( false );
	} );

	test( 'records nothing when the feature is off, even with settings already loaded', async () => {
		mockIsEnabled.mockReturnValue( false );
		const queryClient = new QueryClient();
		queryClient.setQueryData( userSettingsQuery().queryKey, {
			share_invite_enabled: true,
			share_invite_notice_seen: false,
		} as UserSettings );
		const write = nock( API ).post( '/rest/v1.1/me/settings' ).reply( 200, {} );
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		renderMenu( { queryClient } );

		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( screen.queryByText( 'Your shares can help people find you' ) ).not.toBeInTheDocument();
		expect( write.isDone() ).toBe( false );
		expect( mint.isDone() ).toBe( false );
	} );

	test( 'changes nothing when the feature is off', async () => {
		mockIsEnabled.mockReturnValue( false );
		const settings = mockSettings();
		renderMenu();

		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect(
			screen.queryByRole( 'menuitem', { name: /showing me as the sharer/ } )
		).not.toBeInTheDocument();
		expect( settings.isDone() ).toBe( false );
	} );
} );
