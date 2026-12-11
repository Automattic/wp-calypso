/**
 * @vitest-environment jsdom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { vi } from 'vitest';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import { getAllRemotePreferences } from 'calypso/state/preferences/selectors';
import { useHiddenSidebarSections } from '../use-hidden-sidebar-sections';

const API_BASE = 'https://public-api.wordpress.com';
const USER_ID = 123;
const WIRE_PREFERENCE_KEY = 'reader-sidebar-hidden-sections';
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
	return remote?.[ WIRE_PREFERENCE_KEY ];
}

describe( 'useHiddenSidebarSections', () => {
	afterEach( () => {
		window.localStorage.clear();
		nock.cleanAll();
	} );

	it( 'saves hiding a section to account preferences and clears the local fallback', async () => {
		const hideScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social' ] },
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
	} );

	it( 'saves unhiding a section back to an empty list in account preferences', async () => {
		const showScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [] },
			} );

		const { result, store } = renderUseHiddenSidebarSections( {
			remoteValues: { [ WIRE_PREFERENCE_KEY ]: [ 'social' ] },
		} );

		expect( result.current.hiddenSections ).toStrictEqual( [ 'social' ] );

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

	it( 'fetches fresh preferences on warm reload and normalizes saved keys', async () => {
		let resolveFetch: () => void = () => {};
		const fetchGate = new Promise< void >( ( resolve ) => {
			resolveFetch = resolve;
		} );
		const fetchScope = nock( API_BASE )
			.get( '/rest/v1.1/me/preferences' )
			.reply( async () => {
				await fetchGate;
				return [
					200,
					{
						[ USER_SETTING_KEY ]: {
							[ WIRE_PREFERENCE_KEY ]: [ 'tags', 'unknown', 'social', 'tags' ],
						},
					},
				];
			} );

		const { result } = renderUseHiddenSidebarSections( {
			remoteValues: {},
			lastFetchedTimestamp: false,
		} );

		expect( result.current.isReady ).toBe( false );

		resolveFetch();

		await waitFor( () => {
			expect( fetchScope.isDone() ).toBe( true );
			expect( result.current.isReady ).toBe( true );
		} );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'social', 'tags' ] );
	} );

	it( 'recovers from a failed preferences fetch and clears local fallback after a later save succeeds', async () => {
		const fetchScope = nock( API_BASE ).get( '/rest/v1.1/me/preferences' ).reply( 500, {
			error: 'server_error',
		} );
		const saveScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'lists', 'tags' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'lists', 'tags' ] },
			} );

		const { result, store } = renderUseHiddenSidebarSections( {
			remoteValues: { [ WIRE_PREFERENCE_KEY ]: [ 'lists' ] },
			lastFetchedTimestamp: false,
		} );

		expect( result.current.isReady ).toBe( false );

		await waitFor( () => {
			expect( fetchScope.isDone() ).toBe( true );
			expect( result.current.isReady ).toBe( true );
		} );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'lists' ] );

		act( () => {
			result.current.setSectionHidden( 'tags', true );
		} );

		await waitFor( () => {
			expect( saveScope.isDone() ).toBe( true );
			expect( getRemoteHiddenSections( store.getState() ) ).toStrictEqual( [ 'lists', 'tags' ] );
			expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBeNull();
		} );
	} );

	it( 'retries an unsaved user-scoped local fallback on load without leaking across users', async () => {
		window.localStorage.setItem( USER_STORAGE_KEY, JSON.stringify( [ 'lists' ] ) );
		window.localStorage.setItem( OTHER_USER_STORAGE_KEY, JSON.stringify( [ 'tags' ] ) );

		const retryScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'lists' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'lists' ] },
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

	it( 'retains the local fallback without retry-looping when saving fails', async () => {
		let requestCount = 0;
		nock( API_BASE )
			.persist()
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social' ] },
			} )
			.reply( () => {
				requestCount += 1;
				return [ 500, { error: 'save_failed' } ];
			} );

		const { result, store } = renderUseHiddenSidebarSections( { remoteValues: {} } );

		act( () => {
			result.current.setSectionHidden( 'social', true );
		} );

		await waitFor( () => {
			expect( requestCount ).toBe( 1 );
			expect( store.getState().preferences.saving ).toBe( false );
		} );

		await act( async () => {
			await Promise.resolve();
		} );

		expect( requestCount ).toBe( 1 );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'social' ] );
		expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBe( '["social"]' );
	} );

	it( 'serializes rapid toggles so a second save waits until the first save completes', async () => {
		let releaseFirstSave: () => void = () => {};
		const firstSaveGate = new Promise< void >( ( resolve ) => {
			releaseFirstSave = resolve;
		} );
		let firstRequestReceived = false;

		const firstScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social' ] },
			} )
			.reply( async () => {
				firstRequestReceived = true;
				await firstSaveGate;
				return [
					200,
					{
						[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social' ] },
					},
				];
			} );
		const secondScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social', 'tags' ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ WIRE_PREFERENCE_KEY ]: [ 'social', 'tags' ] },
			} );

		const { result, store } = renderUseHiddenSidebarSections();

		act( () => {
			result.current.setSectionHidden( 'social', true );
			result.current.setSectionHidden( 'tags', true );
		} );

		await waitFor( () => {
			expect( firstRequestReceived ).toBe( true );
		} );
		expect( secondScope.isDone() ).toBe( false );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'social', 'tags' ] );

		releaseFirstSave();

		await waitFor( () => {
			expect( firstScope.isDone() ).toBe( true );
			expect( secondScope.isDone() ).toBe( true );
			expect( getRemoteHiddenSections( store.getState() ) ).toStrictEqual( [ 'social', 'tags' ] );
			expect( window.localStorage.getItem( USER_STORAGE_KEY ) ).toBeNull();
		} );
		expect( result.current.hiddenSections ).toStrictEqual( [ 'social', 'tags' ] );
	} );

	it( 'keeps logged-out toggles in memory without touching localStorage or Redux preferences', () => {
		const { result, store } = renderUseHiddenSidebarSections( {
			userId: null,
			remoteValues: null,
			lastFetchedTimestamp: false,
		} );
		const dispatchSpy = vi.spyOn( store, 'dispatch' );

		expect( result.current.isReady ).toBe( true );

		act( () => {
			result.current.setSectionHidden( 'tags', true );
		} );

		expect( result.current.hiddenSections ).toStrictEqual( [ 'tags' ] );
		expect( window.localStorage.length ).toBe( 0 );
		expect( dispatchSpy ).not.toHaveBeenCalled();
		expect( store.getState().preferences.localValues ).toStrictEqual( {} );
		expect( store.getState().preferences.saving ).toBe( false );
	} );
} );
