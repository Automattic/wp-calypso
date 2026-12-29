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

const { mockIsEnabled } = vi.hoisted( () => ( {
	mockIsEnabled: vi.fn( ( flag: string ) => flag === 'reader/share-invite' ),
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

// Like the share button, this unmounts the menu when it closes.
function Menu( { sharedPost = post } ) {
	const trigger = useRef< HTMLButtonElement >( null );
	const [ isOpen, setIsOpen ] = useState( true );
	return (
		<>
			<button ref={ trigger }>Share</button>
			{ isOpen && (
				<ReaderSocialShareSelection
					post={ sharedPost }
					popoverProps={ { isVisible: true, context: trigger } }
					closeMenu={ () => setIsOpen( false ) }
				/>
			) }
			<GlobalNotices />
		</>
	);
}

function mockSettings( settings: Record< string, unknown > ) {
	return nock( API ).get( '/rest/v1.1/me/settings' ).query( true ).reply( 200, settings );
}

function sharedUrl( open: ReturnType< typeof vi.spyOn > ) {
	const intent = new URL( open.mock.calls[ 0 ][ 0 ] as string );
	return intent.searchParams.get( 'url' ) ?? intent.searchParams.get( 'u' );
}

describe( 'ReaderSocialShareSelection with share codes', () => {
	let open: ReturnType< typeof vi.spyOn >;

	beforeEach( () => {
		mockIsEnabled.mockImplementation( ( flag: string ) => flag === 'reader/share-invite' );
		open = vi.spyOn( window, 'open' ).mockImplementation( () => null );
		vi.spyOn( HTMLElement.prototype, 'offsetHeight', 'get' ).mockReturnValue( 20 );
	} );

	afterEach( () => {
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	test( 'shares the link with the share code added', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: true } );
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new', { blog_id: 11, post_id: 22 } )
			.reply( 200, { code: 'Zx9_abcDEF0123456789ab' } );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await waitFor( () => expect( nock.isDone() ).toBe( true ) );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe(
			'https://example.wordpress.com/2026/12/a-post/?share_code=Zx9_abcDEF0123456789ab'
		);
	} );

	test( 'shares the plain link when the server refuses a code', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: true } );
		nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await waitFor( () => expect( nock.isDone() ).toBe( true ) );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /Facebook/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'never shares a code from an earlier opening, which may have been revoked', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: true } );
		const queryClient = new QueryClient();
		queryClient.setQueryData( readShareCodeQuery( 11, 22 ).queryKey, {
			code: 'Old_code0123456789abcd',
		} );
		const mint = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		renderWithProvider( <Menu />, { initialState: signedInState, queryClient, reducers } );

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await waitFor( () => expect( mint.isDone() ).toBe( true ) );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'asks for no code for an external post', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: true } );
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		renderWithProvider( <Menu sharedPost={ { ...post, is_external: true } } />, {
			initialState: signedInState,
			reducers,
		} );

		await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } );
		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( mint.isDone() ).toBe( false );
	} );

	test( 'shows the notice once and records that it was seen', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: false } );
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		const seen = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_notice_seen: true } )
			.reply( 200, { share_invite_notice_seen: true } );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

		expect( await screen.findByText( 'Your shares can help people find you' ) ).toBeVisible();
		await waitFor( () => expect( seen.isDone() ).toBe( true ) );
		expect( screen.getByText( 'Your shares can help people find you' ) ).toBeVisible();
	} );

	test( 'turns showing your name off from the menu', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: true } );
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		const off = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_enabled: false } )
			.reply( 200, { share_invite_enabled: false } );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

		const toggle = await screen.findByRole( 'menuitem', {
			name: /Stop showing me as the sharer/,
		} );
		expect( toggle ).toHaveAccessibleDescription(
			'Your links show your public name and June’s Notebook.'
		);
		await userEvent.click( toggle );

		await waitFor( () => expect( off.isDone() ).toBe( true ) );
		expect(
			await screen.findByText( 'Your links won’t show your name.', { exact: false } )
		).toBeVisible();
	} );

	test( 'says so when turning it off fails', async () => {
		mockSettings( { share_invite_enabled: true, share_invite_notice_seen: true } );
		nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'abc' } );
		nock( API )
			.post( '/rest/v1.1/me/settings' )
			.reply( 500, { error: 'internal', message: 'Nope' } );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

		await userEvent.click(
			await screen.findByRole( 'menuitem', { name: /Stop showing me as the sharer/ } )
		);

		expect(
			await screen.findByText( 'Couldn’t change your sharing setting. Please try again.' )
		).toBeVisible();
	} );

	test( 'shares the plain link without asking when the user turned it off', async () => {
		mockSettings( { share_invite_enabled: false, share_invite_notice_seen: true } );
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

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
		renderWithProvider( <Menu />, { initialState: signedInState, queryClient, reducers } );

		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( screen.queryByText( 'Your shares can help people find you' ) ).not.toBeInTheDocument();
		expect( write.isDone() ).toBe( false );
		expect( mint.isDone() ).toBe( false );
	} );

	test( 'changes nothing when the feature is off', async () => {
		mockIsEnabled.mockReturnValue( false );
		const settings = mockSettings( {} );
		renderWithProvider( <Menu />, { initialState: signedInState, reducers } );

		await userEvent.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect(
			screen.queryByRole( 'menuitem', { name: /showing me as the sharer/ } )
		).not.toBeInTheDocument();
		expect( settings.isDone() ).toBe( false );
	} );
} );
