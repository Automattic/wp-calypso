/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SocialOverviewView } from '../social-overview-view';
import type React from 'react';

vi.mock( 'calypso/reader/components/reader-main', () => ( {
	default: function ReaderMain( { children }: { children: React.ReactNode } ) {
		return <div>{ children }</div>;
	},
} ) );

vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: () => ( { type: '@@TEST/NOOP' } ),
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const BASE = 'https://public-api.wordpress.com';
const ATMOSPHERE_CONNECTIONS = '/wpcom/v2/reader/atmosphere/connections';

function mockAtmosphereConnection( id: number, handle: string, pdsHostname: string ) {
	nock( BASE )
		.get( `${ ATMOSPHERE_CONNECTIONS }/${ id }` )
		.reply( 200, {
			did: `did:plc:${ id }`,
			handle,
			display_name: null,
			description: '',
			avatar: null,
			banner: null,
			counts: { followers: 0, follows: 0, posts: 0 },
			pds_hostname: pdsHostname,
		} );
	nock( BASE )
		.get( `${ ATMOSPHERE_CONNECTIONS }/${ id }/timeline` )
		.query( true )
		.reply( 200, {
			items: [
				{
					uri: `at://did:plc:abc234567defghi234567jk${ id + 1 }/app.bsky.feed.post/3kabcdefghijk`,
					cid: `bafy${ id }`,
					permalink: `https://bsky.app/profile/author${ id }.example/post/1`,
					text: `Post seen by ${ handle }`,
					html: `<p>Post seen by ${ handle }</p>`,
					created_at: '2026-05-20T12:00:00Z',
					indexed_at: null,
					lang: [ 'en' ],
					author: {
						id: `did:plc:author${ id }`,
						handle: `author${ id }.example`,
						display_name: `Author ${ id }`,
						avatar: null,
						profile_url: `https://bsky.app/profile/author${ id }.example`,
					},
					reply_parent: null,
					reply_root: null,
					reason: null,
					embed: null,
					counts: { replies: 0, reposts: 10, likes: 50, quotes: 0 },
				},
			],
			cursor: null,
		} );
	return {
		id,
		did: `did:plc:${ id }`,
		handle,
		display_name: null,
		avatar: null,
		pds_hostname: pdsHostname,
	};
}

describe( 'SocialOverviewView', () => {
	afterEach( () => nock.cleanAll() );

	it( 'names each ATmosphere account after the network its PDS belongs to', async () => {
		const connections = [
			mockAtmosphereConnection( 1, 'hosted.bsky.social', 'morel.us-east.host.bsky.network' ),
			mockAtmosphereConnection( 2, 'selfhosted.example.com', 'pds.example.com' ),
		];
		nock( BASE ).get( ATMOSPHERE_CONNECTIONS ).reply( 200, { connections } );
		nock( BASE ).get( '/wpcom/v2/reader/mastodon/connections' ).reply( 200, { connections: [] } );
		nock( BASE ).get( '/wpcom/v2/reader/fediverse/connections' ).reply( 200, { connections: [] } );

		renderWithProvider( <SocialOverviewView />, {
			queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
		} );

		expect(
			await screen.findByRole( 'link', { name: /@hosted\.bsky\.social/ } )
		).toHaveTextContent( 'Bluesky' );
		expect( screen.getByRole( 'link', { name: /@selfhosted\.example\.com/ } ) ).toHaveTextContent(
			'ATmosphere'
		);

		expect(
			await screen.findByRole( 'link', { name: /Post seen by hosted\.bsky\.social/ } )
		).toContainElement( screen.getByLabelText( 'Bluesky' ) );
		expect(
			screen.getByRole( 'link', { name: /Post seen by selfhosted\.example\.com/ } )
		).toContainElement( screen.getByLabelText( 'ATmosphere' ) );
	} );
} );
