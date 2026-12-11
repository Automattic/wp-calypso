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
import { PREFERENCES_FETCH_SUCCESS, PREFERENCES_RECEIVE } from 'calypso/state/action-types';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import { getAllRemotePreferences, getPreference } from 'calypso/state/preferences/selectors';
import { useNewBlogs } from '../use-new-blogs';

const API_BASE = 'https://public-api.wordpress.com';
const USER_ID = 123;
const HIDDEN_PREFERENCE_KEY = 'reader-discover-new-blogs-hidden';
const LEGACY_HIDDEN_STORAGE_KEY = 'reader-new-blogs-hidden-v1';
const USER_HIDDEN_STORAGE_KEY = `${ LEGACY_HIDDEN_STORAGE_KEY }:${ USER_ID }`;

const sampleApiRecs = {
	updated: '2026-12-01T00:00:00Z',
	recs: [ { blog_id: 101, post_id: 202, score: 0.9 } ],
};

const sampleCachedRecs = {
	updated: '2026-12-01T00:00:00Z',
	recs: [ { blogId: 101, postId: 202, score: 0.9 } ],
};

function renderUseNewBlogs( {
	remoteValues,
	lastFetchedTimestamp = remoteValues ? Date.now() : false,
	queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
}: {
	remoteValues: Record< string, unknown > | null;
	lastFetchedTimestamp?: number | false;
	queryClient?: QueryClient;
} ) {
	const reducer = combineReducers( {
		currentUser: ( state = { id: USER_ID } ) => state,
		preferences: preferencesReducer,
	} );
	const store = createStore(
		reducer,
		{
			currentUser: { id: USER_ID },
			preferences: {
				localValues: {},
				remoteValues,
				fetching: false,
				saving: false,
				lastFetchedTimestamp,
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

function getRemoteHiddenPreference( state: Record< string, unknown > ) {
	const remotePreferences = getAllRemotePreferences( state ) as Record< string, unknown > | null;
	return remotePreferences?.[ HIDDEN_PREFERENCE_KEY ];
}

describe( 'useNewBlogs hide preference', () => {
	const wasEnabled = config.isEnabled( 'reader/discover-new-blogs' );

	beforeEach( () => {
		config.enable( 'reader/discover-new-blogs' );
	} );

	afterEach( () => {
		if ( ! wasEnabled ) {
			config.disable( 'reader/discover-new-blogs' );
		}
		window.localStorage.clear();
		nock.cleanAll();
	} );

	it( 'saves Hide to the account preference and clears the local fallback once saved', async () => {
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

		await waitFor( () => {
			expect( saveScope.isDone() ).toBe( true );
			expect( getRemoteHiddenPreference( store.getState() ) ).toBe( true );
			expect( window.localStorage.getItem( USER_HIDDEN_STORAGE_KEY ) ).toBeNull();
		} );
	} );

	it( 'stays hidden on another browser when the account preference is already set', () => {
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		queryClient.setQueryData( readNewBlogsQueryKey, sampleCachedRecs );
		const recsScope = nock( API_BASE )
			.get( '/wpcom/v2/reader/new-blogs' )
			.reply( 200, sampleApiRecs );

		const { result } = renderUseNewBlogs( {
			remoteValues: { [ HIDDEN_PREFERENCE_KEY ]: true },
			queryClient,
		} );

		expect( result.current.isHidden ).toBe( true );
		expect( result.current.recs ).toStrictEqual( [] );
		expect( queryClient.isFetching( { queryKey: readNewBlogsQueryKey } ) ).toBe( 0 );
		expect( recsScope.isDone() ).toBe( false );
	} );

	it( 'waits for a fresh preferences fetch before exposing cached recs on a returning browser', () => {
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		queryClient.setQueryData( readNewBlogsQueryKey, sampleCachedRecs );

		// Persisted IndexedDB remoteValues can be non-null before the session fetch completes.
		const { result, store } = renderUseNewBlogs( {
			remoteValues: {},
			lastFetchedTimestamp: false,
			queryClient,
		} );

		expect( result.current.isHidden ).toBe( false );
		expect( result.current.recs ).toStrictEqual( [] );

		act( () => {
			store.dispatch( {
				type: PREFERENCES_RECEIVE,
				values: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} );
			store.dispatch( { type: PREFERENCES_FETCH_SUCCESS } );
		} );

		expect( result.current.isHidden ).toBe( true );
		expect( result.current.recs ).toStrictEqual( [] );
	} );

	it( 'does not fetch recs until preferences are fetched in this session', async () => {
		const recsScope = nock( API_BASE )
			.get( '/wpcom/v2/reader/new-blogs' )
			.reply( 200, sampleApiRecs );

		const { result, store, queryClient } = renderUseNewBlogs( {
			remoteValues: null,
			lastFetchedTimestamp: false,
		} );

		expect( queryClient.isFetching( { queryKey: readNewBlogsQueryKey } ) ).toBe( 0 );
		expect( recsScope.isDone() ).toBe( false );

		act( () => {
			store.dispatch( { type: PREFERENCES_RECEIVE, values: {} } );
			store.dispatch( { type: PREFERENCES_FETCH_SUCCESS } );
		} );

		await waitFor( () => {
			expect( recsScope.isDone() ).toBe( true );
			expect( result.current.recs ).toHaveLength( 1 );
		} );
		expect( result.current.recs[ 0 ].blogId ).toBe( 101 );
	} );

	it( 'retries a pending user-scoped local hide once preferences load', async () => {
		window.localStorage.setItem( USER_HIDDEN_STORAGE_KEY, JSON.stringify( true ) );
		const saveScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_PREFERENCE_KEY ]: true },
			} );

		const { result, store } = renderUseNewBlogs( {
			remoteValues: null,
			lastFetchedTimestamp: false,
		} );

		expect( result.current.isHidden ).toBe( true );
		expect( getPreference( store.getState(), HIDDEN_PREFERENCE_KEY ) ).toBeNull();

		act( () => {
			store.dispatch( { type: PREFERENCES_RECEIVE, values: {} } );
			store.dispatch( { type: PREFERENCES_FETCH_SUCCESS } );
		} );

		await waitFor( () => {
			expect( saveScope.isDone() ).toBe( true );
			expect( getRemoteHiddenPreference( store.getState() ) ).toBe( true );
			expect( window.localStorage.getItem( USER_HIDDEN_STORAGE_KEY ) ).toBeNull();
		} );
		expect( result.current.isHidden ).toBe( true );
	} );

	it( 'keeps a legacy unscoped localStorage hide local without writing it to the account', () => {
		window.localStorage.setItem( LEGACY_HIDDEN_STORAGE_KEY, JSON.stringify( true ) );

		const { result, store } = renderUseNewBlogs( { remoteValues: {} } );

		expect( result.current.isHidden ).toBe( true );
		expect( getPreference( store.getState(), HIDDEN_PREFERENCE_KEY ) ).toBeNull();
	} );
} );
