/**
 * @vitest-environment jsdom
 */
import {
	getSiteSubscriptionsQueryKey,
	readNewBlogsQueryKey,
	type SiteSubscriptionsInfiniteData,
} from '@automattic/api-queries';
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
	userId = USER_ID,
	isActive = true,
	lastFetchedTimestamp = remoteValues ? Date.now() : false,
	queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
}: {
	remoteValues: Record< string, unknown > | null;
	userId?: number | null;
	isActive?: boolean;
	lastFetchedTimestamp?: number | false;
	queryClient?: QueryClient;
} ) {
	const reducer = combineReducers( {
		currentUser: ( state = { id: userId } ) => state,
		preferences: preferencesReducer,
	} );
	const store = createStore(
		reducer,
		{
			currentUser: { id: userId },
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
		...renderHook( ( props: { isActive: boolean } ) => useNewBlogs( props ), {
			initialProps: { isActive },
			wrapper,
		} ),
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

function makeCachedSnapshot( blogIds: number[], updated = '2026-12-01T00:00:00Z' ) {
	return {
		updated,
		recs: blogIds.map( ( blogId, index ) => ( {
			blogId,
			postId: blogId * 10,
			score: 1 / ( index + 1 ),
		} ) ),
	};
}

function makeSubscriptionsData(
	items: Array< { blogId: number; isFollowing: boolean } >
): SiteSubscriptionsInfiniteData {
	return {
		pages: [
			{
				page: 1,
				number: items.length,
				totalCount: items.length,
				subscriptions: items.map( ( item ) => ( {
					URL: `https://blog-${ item.blogId }.example.com`,
					feed_URL: `https://blog-${ item.blogId }.example.com/feed`,
					blog_ID: item.blogId,
					is_following: item.isFollowing,
				} ) ),
			},
		],
		pageParams: [ 1 ],
	};
}

function createSeededQueryClient( blogIds: number[], updated = '2026-12-01T00:00:00Z' ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	queryClient.setQueryData( readNewBlogsQueryKey, makeCachedSnapshot( blogIds, updated ) );
	return queryClient;
}

describe( 'useNewBlogs return-visit rotation', () => {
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

	it( 'advances returning readers to unseen recommendations while preserving snapshot fetch positions', () => {
		const queryClient = createSeededQueryClient( [ 101, 102, 103, 104, 105, 106 ] );
		const firstVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );

		expect( firstVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			101, 102, 103, 104, 105, 106,
		] );

		act( () => {
			firstVisit.result.current.markSeen( firstVisit.result.current.recs[ 0 ] );
			firstVisit.result.current.markSeen( firstVisit.result.current.recs[ 1 ] );
			firstVisit.result.current.markSeen( firstVisit.result.current.recs[ 2 ] );
		} );

		// Marking cards seen must not reorder the list during the current visit.
		expect( firstVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			101, 102, 103, 104, 105, 106,
		] );
		firstVisit.unmount();

		const secondVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( secondVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			104, 105, 106, 101, 102, 103,
		] );
		expect( secondVisit.result.current.recs[ 0 ].railcar.fetch_position ).toBe( 4 );
		expect( secondVisit.result.current.recs[ 3 ].railcar.fetch_position ).toBe( 1 );
	} );

	it( 'excludes opened posts on return visits without removing them mid-visit', () => {
		const queryClient = createSeededQueryClient( [ 101, 102, 103, 104 ] );
		const firstVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );

		act( () => {
			firstVisit.result.current.markSeen( firstVisit.result.current.recs[ 0 ] );
			firstVisit.result.current.markSeen( firstVisit.result.current.recs[ 1 ] );
			firstVisit.result.current.markSeen( firstVisit.result.current.recs[ 2 ] );
			firstVisit.result.current.markOpened( firstVisit.result.current.recs[ 1 ] );
		} );

		expect( firstVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			101, 102, 103, 104,
		] );
		firstVisit.unmount();

		const secondVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( secondVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			104, 101, 103,
		] );
	} );

	it( 'rotates least-recently-seen recommendations across visits after the unseen list runs out', () => {
		const queryClient = createSeededQueryClient( [ 101, 102, 103, 104, 105 ] );

		const visit1 = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		act( () => {
			visit1.result.current.recs.slice( 0, 3 ).forEach( visit1.result.current.markSeen );
		} );
		visit1.unmount();

		const visit2 = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( visit2.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			104, 105, 101, 102, 103,
		] );
		act( () => {
			visit2.result.current.recs.slice( 0, 3 ).forEach( visit2.result.current.markSeen );
		} );
		visit2.unmount();

		const visit3 = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( visit3.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			102, 103, 104, 105, 101,
		] );
	} );

	it( 'returns no recommendations once all are opened and resumes when a refresh brings new posts', () => {
		const queryClient = createSeededQueryClient( [ 101, 102 ] );
		const firstVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );

		act( () => {
			firstVisit.result.current.recs.forEach( firstVisit.result.current.markOpened );
		} );
		firstVisit.unmount();

		const exhaustedVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( exhaustedVisit.result.current.recs ).toStrictEqual( [] );
		exhaustedVisit.unmount();

		queryClient.setQueryData(
			readNewBlogsQueryKey,
			makeCachedSnapshot( [ 101, 201, 202 ], '2026-12-08T00:00:00Z' )
		);
		const refreshedVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( refreshedVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			201, 202,
		] );
	} );

	it( 'excludes already-followed blogs while keeping a blog visible if subscribed during the current visit', () => {
		const queryClient = createSeededQueryClient( [ 101, 102, 103, 104 ] );
		queryClient.setQueryData(
			getSiteSubscriptionsQueryKey(),
			makeSubscriptionsData( [
				{ blogId: 102, isFollowing: true },
				{ blogId: 103, isFollowing: false },
			] )
		);

		const firstVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( firstVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			101, 103, 104,
		] );

		act( () => {
			firstVisit.result.current.markFollowToggled( 101 );
			queryClient.setQueryData(
				getSiteSubscriptionsQueryKey(),
				makeSubscriptionsData( [
					{ blogId: 101, isFollowing: true },
					{ blogId: 102, isFollowing: true },
					{ blogId: 103, isFollowing: false },
				] )
			);
		} );

		// Keep blog 101 on screen during the current visit so the Subscribe button shows confirmation.
		expect( firstVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			101, 103, 104,
		] );
		firstVisit.unmount();

		const secondVisit = renderUseNewBlogs( { remoteValues: {}, queryClient } );
		expect( secondVisit.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [ 103, 104 ] );
	} );

	it( 'scopes history per user, recovers from corrupt storage, and refreshes rotation when returning from an inactive view', () => {
		const queryClient = createSeededQueryClient( [ 101, 102, 103, 104, 105 ] );
		const userA = renderUseNewBlogs( { remoteValues: {}, userId: 123, queryClient } );

		act( () => {
			userA.result.current.markSeen( userA.result.current.recs[ 0 ] );
			userA.result.current.markOpened( userA.result.current.recs[ 1 ] );
		} );

		// Returning to the stream from another view in the same mount advances the rotation.
		userA.rerender( { isActive: false } );
		userA.rerender( { isActive: true } );
		expect( userA.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			103, 104, 105, 101,
		] );
		userA.unmount();

		// Another user on the same browser does not inherit user 123's history.
		window.localStorage.setItem( 'reader-new-blogs-history-v1:456', '{not-json' );
		const userB = renderUseNewBlogs( { remoteValues: {}, userId: 456, queryClient } );
		expect( userB.result.current.recs.map( ( rec ) => rec.blogId ) ).toEqual( [
			101, 102, 103, 104, 105,
		] );
	} );
} );
