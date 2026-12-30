/** @vitest-environment jsdom */
import { webcrypto } from 'node:crypto';
import { CookieBanner } from '@automattic/privacy-toolset';
import { dehydrate, onlineManager, QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { useCookieBannerContent } from 'calypso/blocks/cookie-banner/use-cookie-banner-content';
import AsyncLoad from 'calypso/components/async-load';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ReaderShareInvite } from '../index';
import { loadReaderShareInvite } from '../load';

const api = 'https://public-api.wordpress.com';
const code = 'june.123.456.x7KpQ2mN8vRt4LwZ9aBcDe';
const eligible = {
	eligible: true,
	signed_in: true,
	sharer: { display_name: 'June Ellis', avatar_url: 'https://example.com/avatar.jpg' },
	blog: { ID: 42, name: 'June’s Notebook', URL: 'https://example.com' },
};
let account = 100;
const mount = (
	queryClient = new QueryClient( { defaultOptions: { mutations: { retry: false } } } )
) =>
	renderWithProvider( <ReaderShareInvite code={ code } blogId={ 7 } postId={ 8 } />, {
		initialState: { currentUser: { id: ++account } },
		queryClient,
	} );
const resolve = ( response: unknown = eligible ) =>
	nock( api )
		.get( `/rest/v1.1/share-invite/${ code }` )
		.query( { blog_id: 7, post_id: 8 } )
		.reply( 200, response );
const markSeen = () =>
	nock( api ).post( `/rest/v1.1/share-invite/${ code }/seen` ).reply( 200, {} );

const mountEligible = ( response: unknown = eligible ) => {
	resolve( response );
	markSeen();
	mount();
};

beforeAll( () => {
	Object.defineProperty( window, 'crypto', { configurable: true, value: webcrypto } );
} );
afterEach( () => {
	nock.cleanAll();
	localStorage.clear();
} );

it( 'focuses the heading, subscribes with attribution, and confirms only a successful response', async () => {
	const user = userEvent.setup();
	const follow = nock( api )
		.post( '/rest/v1.1/read/following/mine/new', {
			blog_id: 42,
			url: 'https://example.com',
			source: 'share-invite',
			share_code: code,
		} )
		.reply( 200, { subscribed: true } );
	mountEligible();
	expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
	await waitFor( () =>
		expect( screen.getByRole( 'heading', { name: 'June Ellis shared this post' } ) ).toHaveFocus()
	);
	await user.click( screen.getByRole( 'button', { name: 'Subscribe to June’s Notebook' } ) );
	expect( await screen.findByRole( 'status' ) ).toHaveTextContent(
		'You’re now subscribed to June’s Notebook'
	);
	expect( screen.getByRole( 'status' ) ).toHaveFocus();
	expect( follow.isDone() ).toBe( true );
} );

it( 'refreshes the Following feed and marks the blog as followed after subscribing', async () => {
	const user = userEvent.setup();
	const queryClient = new QueryClient();
	const followingKeys = [
		[ 'read', 'stream', 'following' ],
		[ 'read', 'stream', 'infinite', 'following' ],
		[ 'read', 'subscriptions-count' ],
	];
	followingKeys.forEach( ( key ) => queryClient.setQueryData( key, {} ) );
	queryClient.setQueryData( [ 'read', 'sites', 42 ], { ID: 42, is_following: false } );
	nock( api ).post( '/rest/v1.1/read/following/mine/new' ).reply( 200, { subscribed: true } );
	resolve();
	markSeen();
	mount( queryClient );
	await user.click( await screen.findByRole( 'button', { name: 'Subscribe to June’s Notebook' } ) );
	await screen.findByRole( 'status' );
	expect( followingKeys.map( ( key ) => queryClient.getQueryState( key )?.isInvalidated ) ).toEqual(
		[ true, true, true ]
	);
	expect( queryClient.getQueryData( [ 'read', 'sites', 42 ] ) ).toMatchObject( {
		is_following: true,
	} );
} );

it( 'keeps the action and reports a rejected subscription instead of showing success', async () => {
	const user = userEvent.setup();
	nock( api ).post( '/rest/v1.1/read/following/mine/new' ).reply( 200, { subscribed: false } );
	mountEligible();
	await user.click( await screen.findByRole( 'button', { name: 'Subscribe to June’s Notebook' } ) );
	expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
		'Couldn’t subscribe. Try again.'
	);
	expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
	expect( screen.getByRole( 'button', { name: 'Subscribe to June’s Notebook' } ) ).toBeEnabled();
} );

it( 'does not render an ineligible invitation', async () => {
	const request = resolve( { eligible: false } );
	mount();
	await waitFor( () => expect( request.isDone() ).toBe( true ) );
	expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
} );

it( 'blocks Reader shortcuts while open and releases them after Escape', async () => {
	const user = userEvent.setup();
	mountEligible();
	await screen.findByRole( 'dialog' );
	const behind = vi.fn();
	document.addEventListener( 'keydown', behind, true );
	try {
		await user.keyboard( 'jl' );
		expect( behind ).not.toHaveBeenCalled();
		await user.keyboard( '{Escape}' );
		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		await user.keyboard( 'j' );
		expect( behind ).toHaveBeenCalled();
	} finally {
		document.removeEventListener( 'keydown', behind, true );
	}
} );

it( 'waits for a competing dialog and records seen only when the invitation opens', async () => {
	const user = userEvent.setup();
	const blocker = document.createElement( 'dialog' );
	blocker.setAttribute( 'open', '' );
	document.body.append( blocker );
	const request = resolve();
	const seen = markSeen();
	mount();
	await waitFor( () => expect( request.isDone() ).toBe( true ) );
	expect(
		screen.queryByRole( 'heading', { name: 'June Ellis shared this post' } )
	).not.toBeInTheDocument();
	expect( seen.isDone() ).toBe( false );
	blocker.remove();
	await user.click( await screen.findByRole( 'button', { name: 'Keep reading' } ) );
	await waitFor( () => expect( seen.isDone() ).toBe( true ) );
	expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
} );

it( 'waits until the cookie banner is answered', async () => {
	const user = userEvent.setup();
	const Page = () => {
		const [ hasBanner, setHasBanner ] = useState( true );
		const content = useCookieBannerContent();
		return (
			<>
				{ hasBanner && (
					<CookieBanner content={ content } onAccept={ () => setHasBanner( false ) } />
				) }
				<ReaderShareInvite code={ code } blogId={ 7 } postId={ 8 } />
			</>
		);
	};
	const request = resolve();
	const seen = markSeen();
	renderWithProvider( <Page />, {
		initialState: { currentUser: { id: ++account } },
		queryClient: new QueryClient(),
	} );
	await waitFor( () => expect( request.isDone() ).toBe( true ) );
	await new Promise( ( done ) => setTimeout( done, 50 ) );
	expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	expect( seen.isDone() ).toBe( false );
	await user.click( screen.getByRole( 'button', { name: 'Accept all' } ) );
	expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
} );

it( 'fails at once when offline, so the share code is never saved with a paused request', async () => {
	const user = userEvent.setup();
	const queryClient = new QueryClient();
	resolve();
	markSeen();
	mount( queryClient );
	const button = await screen.findByRole( 'button', { name: 'Subscribe to June’s Notebook' } );
	nock( api ).post( '/rest/v1.1/read/following/mine/new' ).replyWithError( 'offline' );
	onlineManager.setOnline( false );
	try {
		await user.click( button );
		expect( JSON.stringify( dehydrate( queryClient ).mutations ) ).not.toContain( code );
		expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
			'Couldn’t subscribe. Try again.'
		);
	} finally {
		onlineManager.setOnline( true );
	}
} );

it( 'preserves the complete accessible blog name while shortening long visible labels', async () => {
	const name = 'June’s Notebook of Everyday Discoveries and Unexpected Adventures';
	mountEligible( { ...eligible, blog: { ...eligible.blog, name } } );
	const button = await screen.findByRole( 'button', { name: `Subscribe to ${ name }` } );
	expect( button ).toHaveTextContent( 'June’s Notebook of Everyday Discoveries…' );
	expect( button ).not.toHaveTextContent( 'Unexpected Adventures' );
} );

it( 'does not show a confirmation when a subscription is pending verification', async () => {
	const user = userEvent.setup();
	nock( api )
		.post( '/rest/v1.1/read/following/mine/new' )
		.reply( 200, { subscribed: true, pending_subscription: true } );
	mountEligible();
	await user.click( await screen.findByRole( 'button', { name: 'Subscribe to June’s Notebook' } ) );
	expect( await screen.findByRole( 'alert' ) ).toBeVisible();
	expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
} );

it( 'loads the actual invitation through the AsyncLoad boundary', async () => {
	resolve();
	markSeen();
	renderWithProvider(
		<AsyncLoad
			require={ loadReaderShareInvite }
			placeholder={ null }
			loadFailureFallback={ null }
			code={ code }
			blogId={ 7 }
			postId={ 8 }
		/>,
		{ initialState: { currentUser: { id: ++account } }, queryClient: new QueryClient() }
	);
	expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
} );

it( 'keeps the shared-post sentence visible for a long sharer and an absent avatar', async () => {
	mountEligible( {
		...eligible,
		sharer: {
			display_name: 'Maximiliana Alexandrovna Konstantinopoulou-Featherstonehaugh',
			avatar_url: '',
		},
	} );
	expect(
		await screen.findByRole( 'heading', {
			name: 'Maximiliana Alexandrovna Konstantinopoulou-Featherstonehaugh shared this post',
		} )
	).toBeVisible();
	expect( screen.queryByRole( 'img' ) ).not.toBeInTheDocument();
} );
