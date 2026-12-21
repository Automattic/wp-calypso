/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { applyMiddleware, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { vi } from 'vitest';
import preferencesReducer from 'calypso/state/preferences/reducer';
import readerUiReducer from 'calypso/state/reader-ui/reducer';
import initialReducer from 'calypso/state/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderSidebarConnections from '../index';

vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: () => ( { type: 'MOCK_TRACKS_EVENT' } ),
} ) );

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
	return {
		id,
		did: `did:plc:${ id }`,
		handle,
		display_name: null,
		avatar: null,
		pds_hostname: pdsHostname,
	};
}

describe( 'ReaderSidebarConnections account labels', () => {
	afterEach( () => nock.cleanAll() );

	test( 'names each ATmosphere account after the network its PDS belongs to', async () => {
		const connections = [
			mockAtmosphereConnection( 1, 'hosted.bsky.social', 'morel.us-east.host.bsky.network' ),
			mockAtmosphereConnection( 2, 'selfhosted.example.com', 'pds.example.com' ),
		];
		nock( BASE ).get( ATMOSPHERE_CONNECTIONS ).reply( 200, { connections } );
		nock( BASE ).get( '/wpcom/v2/reader/mastodon/connections' ).reply( 200, { connections: [] } );
		nock( BASE ).get( '/wpcom/v2/reader/fediverse/connections' ).reply( 200, { connections: [] } );

		const reducer = initialReducer.addReducer!( [ 'preferences' ], preferencesReducer ).addReducer!(
			[ 'readerUi' ],
			readerUiReducer
		);
		const store = createStore(
			reducer,
			{
				currentUser: { id: 123 },
				preferences: {
					localValues: {},
					remoteValues: { 'reader-sidebar-connections-open': true },
					fetching: false,
					saving: false,
					lastFetchedTimestamp: Date.now(),
					lastSaveError: null,
				},
			},
			applyMiddleware( thunkMiddleware )
		);

		renderWithProvider(
			<ul>
				<ReaderSidebarConnections path="/reader" />
			</ul>,
			{
				store,
				queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
			}
		);

		expect(
			await screen.findByRole( 'link', { name: /@hosted\.bsky\.social/ } )
		).toHaveTextContent( 'Bluesky' );
		expect( screen.getByRole( 'link', { name: /@selfhosted\.example\.com/ } ) ).toHaveTextContent(
			'ATmosphere'
		);
	} );
} );
