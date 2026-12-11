import nock from 'nock';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { vi } from 'vitest';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import readerUiReducer from 'calypso/state/reader-ui/reducer';
import { deserialize } from 'calypso/state/utils';
import {
	toggleReaderSidebarConnections,
	toggleReaderSidebarFollowing,
	toggleReaderSidebarLists,
	toggleReaderSidebarOrganization,
	toggleReaderSidebarTags,
} from '../actions';
import { SIDEBAR_PREFERENCE_KEYS } from '../constants';
import {
	isConnectionsOpen,
	isFollowingOpen,
	isListsOpen,
	isOrganizationOpen,
	isTagsOpen,
} from '../selectors';
import type { AppState } from 'calypso/types';

vi.mock( 'calypso/reader/stats', () => ( {
	recordAction: vi.fn(),
	recordGaEvent: vi.fn(),
	recordTrack: vi.fn(),
} ) );

const API_BASE = 'https://public-api.wordpress.com';
const USER_ID = 123;

function createTestStore( {
	userId = USER_ID as number | null,
	remoteValues = {} as Record< string, unknown > | null,
	readerUiState,
}: {
	userId?: number | null;
	remoteValues?: Record< string, unknown > | null;
	readerUiState?: Record< string, unknown >;
} = {} ) {
	const rootReducer = combineReducers( {
		currentUser: ( state = { id: userId } ) => state,
		preferences: preferencesReducer,
		readerUi: readerUiReducer,
	} );

	const initialState: Record< string, unknown > = {
		currentUser: { id: userId },
		preferences: {
			localValues: {},
			remoteValues,
			fetching: false,
			saving: false,
			lastFetchedTimestamp: remoteValues ? Date.now() : false,
			lastSaveError: null,
		},
	};
	if ( readerUiState ) {
		initialState.readerUi = readerUiState;
	}

	return createStore( rootReducer, initialState, applyMiddleware( thunkMiddleware ) );
}

describe( 'reader-ui sidebar toggle persistence', () => {
	afterEach( () => {
		nock.cleanAll();
	} );

	test.each( [
		{
			name: 'Recent',
			key: SIDEBAR_PREFERENCE_KEYS.following,
			toggle: toggleReaderSidebarFollowing,
			selector: isFollowingOpen,
		},
		{
			name: 'Social feeds',
			key: SIDEBAR_PREFERENCE_KEYS.connections,
			toggle: toggleReaderSidebarConnections,
			selector: isConnectionsOpen,
		},
		{
			name: 'Lists',
			key: SIDEBAR_PREFERENCE_KEYS.lists,
			toggle: toggleReaderSidebarLists,
			selector: isListsOpen,
		},
		{
			name: 'Tags',
			key: SIDEBAR_PREFERENCE_KEYS.tags,
			toggle: toggleReaderSidebarTags,
			selector: isTagsOpen,
		},
	] )(
		'saves $name open and closed state to account preferences and restores it on reload',
		async ( { key, toggle, selector } ) => {
			const openScope = nock( API_BASE )
				.post( '/rest/v1.1/me/preferences', {
					[ USER_SETTING_KEY ]: { [ key ]: true },
				} )
				.reply( 200, {
					[ USER_SETTING_KEY ]: { [ key ]: true },
				} );
			const closeScope = nock( API_BASE )
				.post( '/rest/v1.1/me/preferences', {
					[ USER_SETTING_KEY ]: { [ key ]: false },
				} )
				.reply( 200, {
					[ USER_SETTING_KEY ]: { [ key ]: false },
				} );

			const store = createTestStore();
			expect( selector( store.getState() as AppState ) ).toBe( false );

			await store.dispatch( toggle() as never );
			expect( selector( store.getState() as AppState ) ).toBe( true );
			expect( openScope.isDone() ).toBe( true );

			const reloadedOpenStore = createTestStore( { remoteValues: { [ key ]: true } } );
			expect( selector( reloadedOpenStore.getState() as AppState ) ).toBe( true );

			await store.dispatch( toggle() as never );
			expect( selector( store.getState() as AppState ) ).toBe( false );
			expect( closeScope.isDone() ).toBe( true );

			const reloadedClosedStore = createTestStore( { remoteValues: { [ key ]: false } } );
			expect( selector( reloadedClosedStore.getState() as AppState ) ).toBe( false );
		}
	);

	test( 'saves organization toggle IDs to account preferences and restores them on reload', async () => {
		const key = SIDEBAR_PREFERENCE_KEYS.organizations;
		const openOrg1 = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ key ]: [ 1 ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ key ]: [ 1 ] },
			} );
		const openOrg2 = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ key ]: [ 1, 2 ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ key ]: [ 1, 2 ] },
			} );
		const closeOrg1 = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ key ]: [ 2 ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ key ]: [ 2 ] },
			} );

		const store = createTestStore();

		await store.dispatch( toggleReaderSidebarOrganization( { organizationId: 1 } ) as never );
		await store.dispatch( toggleReaderSidebarOrganization( { organizationId: 2 } ) as never );
		await store.dispatch( toggleReaderSidebarOrganization( { organizationId: 1 } ) as never );

		expect( openOrg1.isDone() ).toBe( true );
		expect( openOrg2.isDone() ).toBe( true );
		expect( closeOrg1.isDone() ).toBe( true );

		const reloadedStore = createTestStore( { remoteValues: { [ key ]: [ 2 ] } } );
		expect( isOrganizationOpen( reloadedStore.getState() as AppState, 1 ) ).toBe( false );
		expect( isOrganizationOpen( reloadedStore.getState() as AppState, 2 ) ).toBe( true );
	} );

	test( 'falls back to persisted readerUi state when no account preference exists and defaults missing isConnectionsOpen to false', () => {
		const deserialized = deserialize( readerUiReducer, {
			sidebar: {
				isFollowingOpen: true,
				isListsOpen: false,
				isTagsOpen: false,
				openOrganizations: [ 1 ],
			},
		} );

		const store = createTestStore( {
			remoteValues: {},
			readerUiState: deserialized,
		} );

		expect( isFollowingOpen( store.getState() as AppState ) ).toBe( true );
		expect( isConnectionsOpen( store.getState() as AppState ) ).toBe( false );
		expect( isOrganizationOpen( store.getState() as AppState, 1 ) ).toBe( true );
	} );

	test( 'keeps logged-out toggles local without sending a preference request', async () => {
		const store = createTestStore( { userId: null } );

		await store.dispatch( toggleReaderSidebarFollowing() as never );

		expect( isFollowingOpen( store.getState() as AppState ) ).toBe( true );
	} );
} );
