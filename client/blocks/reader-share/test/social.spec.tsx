/**
 * @vitest-environment jsdom
 */

import { readShareCodeQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useRef, useState } from 'react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderSocialShareSelection from '../social';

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
function Menu( { sharedPost = post } ) {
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
					closeMenu={ () => setTimeout( () => setIsOpen( false ), 0 ) }
				/>
			) }
		</>
	);
}

function renderMenu( {
	sharedPost,
	queryClient,
}: { sharedPost?: typeof post; queryClient?: QueryClient } = {} ) {
	renderWithProvider( <Menu sharedPost={ sharedPost } />, {
		initialState: signedInState,
		queryClient,
	} );
}

function sharedUrl( open: ReturnType< typeof vi.spyOn > ) {
	const intent = new URL( open.mock.calls[ 0 ][ 0 ] as string );
	return intent.searchParams.get( 'url' ) ?? intent.searchParams.get( 'u' );
}

// The menu shows nothing when the code arrives, so give the answer a moment to reach it.
async function settled( request: nock.Scope ) {
	await waitFor( () => expect( request.isDone() ).toBe( true ) );
	await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );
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
		const mint = nock( API )
			.post( '/rest/v1.1/me/share-codes/new', { blog_id: 11, post_id: 22 } )
			.reply( 200, { code: 'Zx9_abcDEF0123456789ab' } );
		const user = userEvent.setup();
		renderMenu();

		await settled( mint );
		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe(
			'https://example.wordpress.com/2026/12/a-post/?sb=Zx9_abcDEF0123456789ab'
		);
	} );

	test( 'shares the plain link when the server refuses a code', async () => {
		const mint = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		const user = userEvent.setup();
		renderMenu();

		await settled( mint );
		await user.click( screen.getByRole( 'menuitem', { name: /Facebook/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'never shares a code from an earlier opening, which may have been revoked', async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData( readShareCodeQuery( 11, 22 ).queryKey, {
			code: 'Old_code0123456789abcd',
		} );
		const mint = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 403, { error: 'share_invite_disabled', message: 'Off' } );
		const user = userEvent.setup();
		renderMenu( { queryClient } );

		await settled( mint );
		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
	} );

	test( 'asks for no code for an external post', async () => {
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		const user = userEvent.setup();
		renderMenu( { sharedPost: { ...post, is_external: true } } );

		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( mint.isDone() ).toBe( false );
	} );

	test( 'asks for a new code when reopened before the last request ends', async () => {
		const first = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.delay( 200 )
			.reply( 200, { code: 'First_opening_code0000' } );
		const second = nock( API )
			.post( '/rest/v1.1/me/share-codes/new' )
			.reply( 200, { code: 'Second_opening_code000' } );
		const user = userEvent.setup();
		renderMenu();
		await waitFor( () => expect( first.isDone() ).toBe( true ) );

		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Share' } ) );
		await waitFor( () => expect( second.isDone() ).toBe( true ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 300 ) );
		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( `${ post.URL }?sb=Second_opening_code000` );
	} );

	test.each( [
		{ status: 200, reply: { code: 'Zx9_abcDEF0123456789ab' }, withShareCode: true },
		{ status: 403, reply: { error: 'share_invite_disabled' }, withShareCode: false },
	] )(
		'records with_share_code: $withShareCode for a copied link',
		async ( { status, reply, withShareCode } ) => {
			const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( status, reply );
			const user = userEvent.setup();
			renderMenu();

			await settled( mint );
			await user.click( screen.getByRole( 'menuitem', { name: 'Copy link' } ) );

			expect( mockTracksEvent ).toHaveBeenCalledExactlyOnceWith(
				'calypso_reader_share_action_picked',
				{ action: 'copy_link', with_share_code: withShareCode },
				{ post }
			);
		}
	);

	test( 'changes nothing when the feature is off', async () => {
		mockIsEnabled.mockReturnValue( false );
		const mint = nock( API ).post( '/rest/v1.1/me/share-codes/new' ).reply( 200, { code: 'x' } );
		const user = userEvent.setup();
		renderMenu();

		await user.click( screen.getByRole( 'menuitem', { name: /X/ } ) );

		expect( sharedUrl( open ) ).toBe( post.URL );
		expect( mint.isDone() ).toBe( false );
	} );
} );
