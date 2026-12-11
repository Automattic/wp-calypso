/**
 * @vitest-environment jsdom
 */
import { readNewBlogsQueryKey } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { PREFERENCES_RECEIVE } from 'calypso/state/action-types';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import { getPreference } from 'calypso/state/preferences/selectors';
import { useNewBlogs } from '../use-new-blogs';

const API_BASE = 'https://public-api.wordpress.com';
const HIDDEN_PREFERENCE_KEY = 'reader-discover-new-blogs-hidden';
const HIDDEN_STORAGE_KEY = 'reader-new-blogs-hidden-v1';

const sampleApiRecs = {
	updated: '2026-12-01T00:00:00Z',
	recs: [ { blog_id: 101, post_id: 202, score: 0.9 } ],
};

function renderUseNewBlogs( {
	remoteValues,
	queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
}: {
	remoteValues: Record< string, unknown > | null;
	queryClient?: QueryClient;
} ) {
	const reducer = combineReducers( {
		currentUser: ( state = { id: 123 } ) => state,
		preferences: preferencesReducer,
	} );
	const store = createStore(
		reducer,
		{
			currentUser: { id: 123 },
			preferences: {
				localValues: {},
				remoteValues,
				fetching: false,
				saving: false,
				lastFetchedTimestamp: remoteValues ? Date.now() : false,
				lastSaveError: null,
			},
		},
		applyMiddleware( thunkMiddleware )
	);

	const wrapper = ( { children }: { children: ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>{ children }</Provider>
		</QueryClientProvider>
	);

	return {
		store,
		queryClient,
		...renderHook( () => useNewBlogs(), { wrapper } ),
	};
}

describe( 'useNewBlogs hide preference', () => {
	const wasEnabled = config.isEnabled( 'reader/discover-new-blogs' );

	beforeEach( () => {
		config.enable( 'reader/discover-new-blogs' );
		window.localStorage.clear();
		nock.cleanAll();
	} );

	afterEach( () => {
		if ( ! wasEnabled ) {
			config.disable( 'reader/discover-new-blogs' );
		}
		window.localStorage.clear();
		nock.cleanAll();
	} );

	it( 'saves Hide to the account preference and hides the module', async () => {
		nock( API_BASE ).get( '/wpcom/v2/reader/new-blogs' ).reply( 200, sampleApiRecs );
		const saveScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} );

		const { result, store } = renderUseNewBlogs( { remoteValues: {} } );

		await waitFor( () => expect( result.current.recs ).toHaveLength( 1 ) );
		expect( result.current.isHidden ).toBe( false );

		act( () => {
			result.current.hide();
		} );

		expect( result.current.isHidden ).toBe( true );
		expect( result.current.recs ).toStrictEqual( [] );

		await waitFor( () => expect( saveScope.isDone() ).toBe( true ) );
		expect( getPreference( store.getState(), HIDDEN_PREFERENCE_KEY ) ).toBe( true );
		expect( window.localStorage.getItem( HIDDEN_STORAGE_KEY ) ).toBeNull();
	} );

	it( 'stays hidden on another browser when the account preference is already set', () => {
		const recsScope = nock( API_BASE )
			.get( '/wpcom/v2/reader/new-blogs' )
			.reply( 200, sampleApiRecs );

		const { result } = renderUseNewBlogs( {
			remoteValues: { [ HIDDEN_PREFERENCE_KEY ]: true },
		} );

		expect( result.current.isHidden ).toBe( true );
		expect( result.current.recs ).toStrictEqual( [] );
		expect( recsScope.isDone() ).toBe( false );
	} );

	it( 'waits for remote preferences before exposing cached recs or fetching', async () => {
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		queryClient.setQueryData( readNewBlogsQueryKey, {
			updated: '2026-12-01T00:00:00Z',
			recs: [ { blogId: 101, postId: 202, score: 0.9 } ],
		} );

		const { result, store } = renderUseNewBlogs( { remoteValues: null, queryClient } );

		expect( result.current.isHidden ).toBe( false );
		expect( result.current.recs ).toStrictEqual( [] );

		act( () => {
			store.dispatch( { type: PREFERENCES_RECEIVE, values: {} } );
		} );

		await waitFor( () => expect( result.current.recs ).toHaveLength( 1 ) );
		expect( result.current.recs[ 0 ].blogId ).toBe( 101 );
	} );

	it( 'migrates a pre-existing localStorage hide to the account preference once remote preferences load', async () => {
		window.localStorage.setItem( HIDDEN_STORAGE_KEY, JSON.stringify( true ) );
		const saveScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} );

		const { result, store } = renderUseNewBlogs( { remoteValues: null } );

		expect( result.current.isHidden ).toBe( true );
		expect( saveScope.isDone() ).toBe( false );

		act( () => {
			store.dispatch( { type: PREFERENCES_RECEIVE, values: {} } );
		} );

		await waitFor( () => expect( saveScope.isDone() ).toBe( true ) );
		expect( result.current.isHidden ).toBe( true );
		expect( getPreference( store.getState(), HIDDEN_PREFERENCE_KEY ) ).toBe( true );
		expect( window.localStorage.getItem( HIDDEN_STORAGE_KEY ) ).toBeNull();
	} );
} );
