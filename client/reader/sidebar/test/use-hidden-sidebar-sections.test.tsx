/**
 * @vitest-environment jsdom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import {
	PREFERENCES_FETCH,
	PREFERENCES_FETCH_FAILURE,
	PREFERENCES_FETCH_SUCCESS,
	PREFERENCES_RECEIVE,
} from 'calypso/state/action-types';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import { getAllRemotePreferences } from 'calypso/state/preferences/selectors';
import {
	HIDDEN_SECTIONS_PREFERENCE_KEY,
	useHiddenSidebarSections,
} from '../use-hidden-sidebar-sections';

const API_BASE = 'https://public-api.wordpress.com';
const USER_ID = 123;
const USER_STORAGE_KEY = `reader-sidebar-hidden-sections-v1:${ USER_ID }`;
const OTHER_USER_STORAGE_KEY = 'reader-sidebar-hidden-sections-v1:999';

function renderUseHiddenSidebarSections( {
	userId = USER_ID,
	remoteValues = {},
	lastFetchedTimestamp = remoteValues !== null ? Date.now() : false,
}: {
	userId?: number | null;
	remoteValues?: Record< string, unknown > | null;
	lastFetchedTimestamp?: number | false;
} = {} ) {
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
		<Provider store={ store }>{ children }</Provider>
	);

	return {
		store,
		...renderHook( () => useHiddenSidebarSections(), { wrapper } ),
	};
}

function getRemoteHiddenSections( state: Record< string, unknown > ) {
	const remote = getAllRemotePreferences( state ) as Record< string, unknown > | null;
	return remote?.[ HIDDEN_SECTIONS_PREFERENCE_KEY ];
}

describe( 'useHiddenSidebarSections', () => {
	afterEach( () => {
		window.localStorage.clear();
		nock.cleanAll();
	} );

	it( 'saves hiding and unhiding to account preferences and clears the local fallback once saved', async () => {
		const hideScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'social' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'social' ] },
			} );

		const { result, store } = renderUseHiddenSidebarSections();

		expect( result.current.isReady ).toBe( true );
		expect( result.current.hiddenSections ).toStrictEqual( [] );

		act( () => {
			result.current.setSectionHidden( 'social', true );
		} );

		expect( result.current.hiddenSections ).toStrictEqual( [ 'social' ] );
		expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBe( '["social"]' );

		await waitFor( () => {
			expect( hideScope.isDone() ).toBe( true );
			expect( getRemoteHiddenSections( store.getState() ) ).toStrictEqual( [ 'social' ] );
			expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBeNull();
		} );

		const showScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [] },
			} );

		act( () => {
			result.current.setSectionHidden( 'social', false );
		} );

		expect( result.current.hiddenSections ).toStrictEqual( [] );

		await waitFor( () => {
			expect( showScope.isDone() ).toBe( true );
			expect( getRemoteHiddenSections( store.getState() ) ).toStrictEqual( [] );
			expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBeNull();
		} );
	} );

	it( 'waits for fresh remote preferences on warm reload and normalizes saved keys', () => {
		const { result, store } = renderUseHiddenSidebarSections( {
			remoteValues: {},
			lastFetchedTimestamp: false,
		} );

		expect( result.current.isReady ).toBe( false );

		act( () => {
			store.dispatch( {
				type: PREFERENCES_RECEIVE,
				values: {
					[ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'tags', 'unknown', 'social', 'tags' ],
				},
			} );
			store.dispatch( { type: PREFERENCES_FETCH_SUCCESS } );
		} );

		expect( result.current.isReady ).toBe( true );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'social', 'tags' ] );
	} );

	it( 'becomes ready after a failed preferences fetch so sections do not stay stuck hidden', () => {
		const { result, store } = renderUseHiddenSidebarSections( {
			remoteValues: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'lists' ] },
			lastFetchedTimestamp: false,
		} );

		expect( result.current.isReady ).toBe( false );

		act( () => {
			store.dispatch( { type: PREFERENCES_FETCH } );
		} );
		expect( result.current.isReady ).toBe( false );

		act( () => {
			store.dispatch( { type: PREFERENCES_FETCH_FAILURE, error: new Error( 'offline' ) } );
		} );

		expect( result.current.isReady ).toBe( true );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'lists' ] );
	} );

	it( 'retries an unsaved user-scoped local fallback on load without leaking across users', async () => {
		window.localStorage.setItem( USER_STORAGE_KEY, JSON.stringify( [ 'lists' ] ) );
		window.localStorage.setItem( OTHER_USER_STORAGE_KEY, JSON.stringify( [ 'tags' ] ) );

		const retryScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'lists' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'lists' ] },
			} );

		const { result, store } = renderUseHiddenSidebarSections( { remoteValues: {} } );

		expect( result.current.hiddenSections ).toStrictEqual( [ 'lists' ] );

		await waitFor( () => {
			expect( retryScope.isDone() ).toBe( true );
			expect( getRemoteHiddenSections( store.getState() ) ).toStrictEqual( [ 'lists' ] );
			expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBeNull();
		} );
		expect( window.localStorage.getItem( OTHER_USER_STORAGE_KEY ) ).toBe( '["tags"]' );
	} );

	it( 'serializes rapid toggles so an earlier save response cannot overwrite a newer toggle', async () => {
		const firstScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'social' ] },
			} )
			.delay( 30 )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'social' ] },
			} );
		const secondScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'social', 'tags' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ HIDDEN_SECTIONS_PREFERENCE_KEY ]: [ 'social', 'tags' ] },
			} );

		const { result, store } = renderUseHiddenSidebarSections();

		act( () => {
			result.current.setSectionHidden( 'social', true );
			result.current.setSectionHidden( 'tags', true );
		} );

		expect( result.current.hiddenSections ).toStrictEqual( [ 'social', 'tags' ] );

		await waitFor( () => {
			expect( firstScope.isDone() ).toBe( true );
			expect( secondScope.isDone() ).toBe( true );
			expect( getRemoteHiddenSections( store.getState() ) ).toStrictEqual( [ 'social', 'tags' ] );
			expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBeNull();
		} );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'social', 'tags' ] );
	} );

	it( 'keeps logged-out toggles in memory without touching localStorage or remote preferences', () => {
		const { result } = renderUseHiddenSidebarSections( {
			userId: null,
			remoteValues: null,
			lastFetchedTimestamp: false,
		} );

		expect( result.current.isReady ).toBe( true );

		act( () => {
			result.current.setSectionHidden( 'tags', true );
		} );

		expect( result.current.hiddenSections ).toStrictEqual( [ 'tags' ] );
		expect( window.localStorage.length ).toBe( 0 );
	} );
} );
