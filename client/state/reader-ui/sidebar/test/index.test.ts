import nock from 'nock';
import { AnyAction, applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk as thunkMiddleware, type ThunkDispatch } from 'redux-thunk';
import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import readerUiReducer from 'calypso/state/reader-ui/reducer';
import { deserialize } from 'calypso/state/utils';
import {
	openReaderSidebarConnections,
	openReaderSidebarLists,
	openReaderSidebarTags,
	toggleReaderSidebarConnections,
	toggleReaderSidebarFollowing,
	toggleReaderSidebarLists,
	toggleReaderSidebarOrganization,
	toggleReaderSidebarTags,
} from '../actions';
import {
	hasConnectionsOpenPreference,
	hasListsOpenPreference,
	hasTagsOpenPreference,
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

vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: () => ( { type: 'MOCK_TRACKS_EVENT' } ),
} ) );

const API_BASE = 'https://public-api.wordpress.com';
const USER_ID = 123;

type TestDispatch = ThunkDispatch< AppState, unknown, AnyAction >;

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

	const store = createStore( rootReducer, initialState, applyMiddleware( thunkMiddleware ) );
	return {
		store,
		dispatch: store.dispatch as TestDispatch,
		getState: () => store.getState() as AppState,
	};
}

const BOOLEAN_SECTIONS = [
	{
		name: 'Recent',
		wireKey: 'reader-sidebar-recent-open',
		reducerKey: 'isFollowingOpen',
		toggle: toggleReaderSidebarFollowing,
		selector: isFollowingOpen,
	},
	{
		name: 'Social feeds',
		wireKey: 'reader-sidebar-connections-open',
		reducerKey: 'isConnectionsOpen',
		toggle: toggleReaderSidebarConnections,
		selector: isConnectionsOpen,
	},
	{
		name: 'Lists',
		wireKey: 'reader-sidebar-lists-open',
		reducerKey: 'isListsOpen',
		toggle: toggleReaderSidebarLists,
		selector: isListsOpen,
	},
	{
		name: 'Tags',
		wireKey: 'reader-sidebar-tags-open',
		reducerKey: 'isTagsOpen',
		toggle: toggleReaderSidebarTags,
		selector: isTagsOpen,
	},
] as const;

describe( 'reader-ui sidebar toggle persistence', () => {
	afterEach( () => {
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	test.each( BOOLEAN_SECTIONS )(
		'saves $name toggles to account preferences with the expected wire key',
		async ( { wireKey, toggle, selector } ) => {
			const openScope = nock( API_BASE )
				.post( '/rest/v1.1/me/preferences', {
					[ USER_SETTING_KEY ]: { [ wireKey ]: true },
				} )
				.reply( 200, {
					[ USER_SETTING_KEY ]: { [ wireKey ]: true },
				} );
			const closeScope = nock( API_BASE )
				.post( '/rest/v1.1/me/preferences', {
					[ USER_SETTING_KEY ]: { [ wireKey ]: false },
				} )
				.reply( 200, {
					[ USER_SETTING_KEY ]: { [ wireKey ]: false },
				} );

			const { dispatch, getState } = createTestStore();
			expect( selector( getState() ) ).toBe( false );

			await dispatch( toggle() );
			expect( selector( getState() ) ).toBe( true );
			expect( openScope.isDone() ).toBe( true );

			await dispatch( toggle() );
			expect( selector( getState() ) ).toBe( false );
			expect( closeScope.isDone() ).toBe( true );
		}
	);

	test.each( BOOLEAN_SECTIONS )(
		'prefers explicit saved $name preference (including false) over persisted readerUi state',
		( { wireKey, reducerKey, selector } ) => {
			const openPrefStore = createTestStore( {
				remoteValues: { [ wireKey ]: true },
				readerUiState: deserialize( readerUiReducer, {
					sidebar: { [ reducerKey ]: false },
				} ),
			} );
			expect( selector( openPrefStore.getState() ) ).toBe( true );

			const closedPrefStore = createTestStore( {
				remoteValues: { [ wireKey ]: false },
				readerUiState: deserialize( readerUiReducer, {
					sidebar: { [ reducerKey ]: true },
				} ),
			} );
			expect( selector( closedPrefStore.getState() ) ).toBe( false );
		}
	);

	test( 'saves organization open IDs and lets saved preferences override persisted readerUi state', async () => {
		const wireKey = 'reader-sidebar-organizations-open';
		const openOrg1 = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ wireKey ]: [ 1 ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ wireKey ]: [ 1 ] },
			} );
		const openOrg2 = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ wireKey ]: [ 1, 2 ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ wireKey ]: [ 1, 2 ] },
			} );
		const closeOrg1 = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ wireKey ]: [ 2 ] },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ wireKey ]: [ 2 ] },
			} );

		const { dispatch, getState } = createTestStore();

		await dispatch( toggleReaderSidebarOrganization( { organizationId: 1 } ) );
		expect( isOrganizationOpen( getState(), 1 ) ).toBe( true );

		await dispatch( toggleReaderSidebarOrganization( { organizationId: 2 } ) );
		expect( isOrganizationOpen( getState(), 2 ) ).toBe( true );

		await dispatch( toggleReaderSidebarOrganization( { organizationId: 1 } ) );
		expect( isOrganizationOpen( getState(), 1 ) ).toBe( false );
		expect( isOrganizationOpen( getState(), 2 ) ).toBe( true );
		expect( openOrg1.isDone() ).toBe( true );
		expect( openOrg2.isDone() ).toBe( true );
		expect( closeOrg1.isDone() ).toBe( true );

		const reloadedClosedStore = createTestStore( {
			remoteValues: { [ wireKey ]: [] },
			readerUiState: deserialize( readerUiReducer, {
				sidebar: { openOrganizations: [ 1 ] },
			} ),
		} );
		expect( isOrganizationOpen( reloadedClosedStore.getState(), 1 ) ).toBe( false );
	} );

	test( 'serializes rapid toggles on the same key so an earlier response cannot overwrite the final state', async () => {
		const wireKey = 'reader-sidebar-recent-open';
		const pendingCalls: Array< {
			payload: Record< string, unknown >;
			resolve: ( value: unknown ) => void;
		} > = [];
		const putSpy = vi
			.spyOn( wpcom.req, 'put' )
			.mockImplementation( ( _path: unknown, payload: unknown ) => {
				return new Promise( ( resolve ) => {
					pendingCalls.push( { payload: payload as Record< string, unknown >, resolve } );
				} );
			} );

		const { dispatch, getState } = createTestStore();

		const firstSave = dispatch( toggleReaderSidebarFollowing() );
		await Promise.resolve();
		expect( putSpy ).toHaveBeenCalledTimes( 1 );

		const secondSave = dispatch( toggleReaderSidebarFollowing() );
		expect( isFollowingOpen( getState() ) ).toBe( false );
		expect( putSpy ).toHaveBeenCalledTimes( 1 );

		pendingCalls[ 0 ].resolve( pendingCalls[ 0 ].payload );
		await vi.waitFor( () => expect( putSpy ).toHaveBeenCalledTimes( 2 ) );
		expect( isFollowingOpen( getState() ) ).toBe( false );

		pendingCalls[ 1 ].resolve( pendingCalls[ 1 ].payload );
		await Promise.all( [ firstSave, secondSave ] );

		expect( isFollowingOpen( getState() ) ).toBe( false );
		expect( pendingCalls.map( ( call ) => call.payload ) ).toEqual( [
			{ [ USER_SETTING_KEY ]: { [ wireKey ]: true } },
			{ [ USER_SETTING_KEY ]: { [ wireKey ]: false } },
		] );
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

		const { getState } = createTestStore( {
			remoteValues: {},
			readerUiState: deserialized,
		} );

		expect( isFollowingOpen( getState() ) ).toBe( true );
		expect( isConnectionsOpen( getState() ) ).toBe( false );
		expect( isOrganizationOpen( getState(), 1 ) ).toBe( true );
	} );

	test( 'keeps logged-out toggles local without sending a preference request', async () => {
		const prefScope = nock( API_BASE ).post( '/rest/v1.1/me/preferences' ).reply( 200, {} );
		const { store, dispatch, getState } = createTestStore( { userId: null } );

		await dispatch( toggleReaderSidebarFollowing() );

		expect( isFollowingOpen( getState() ) ).toBe( true );
		expect( prefScope.isDone() ).toBe( false );
		expect( store.getState().preferences.localValues ).toEqual( {} );
		expect( store.getState().preferences.lastSaveError ).toBeNull();
	} );

	test( 'keeps organization toggles local until remote preferences finish loading', async () => {
		const prefScope = nock( API_BASE ).post( '/rest/v1.1/me/preferences' ).reply( 200, {} );
		const { store, dispatch, getState } = createTestStore( { remoteValues: null } );

		await dispatch( toggleReaderSidebarOrganization( { organizationId: 1 } ) );

		expect( isOrganizationOpen( getState(), 1 ) ).toBe( true );
		expect( store.getState().preferences.localValues ).toEqual( {} );
		expect( prefScope.isDone() ).toBe( false );
	} );

	test( 'opens sections locally without writing preferences and detects saved false preferences', () => {
		const prefScope = nock( API_BASE ).post( '/rest/v1.1/me/preferences' ).reply( 200, {} );
		const { dispatch, getState } = createTestStore();

		expect( hasConnectionsOpenPreference( getState() ) ).toBe( false );
		expect( hasListsOpenPreference( getState() ) ).toBe( false );
		expect( hasTagsOpenPreference( getState() ) ).toBe( false );

		dispatch( openReaderSidebarConnections() );
		dispatch( openReaderSidebarConnections() );
		dispatch( openReaderSidebarLists() );
		dispatch( openReaderSidebarTags() );

		expect( isConnectionsOpen( getState() ) ).toBe( true );
		expect( isListsOpen( getState() ) ).toBe( true );
		expect( isTagsOpen( getState() ) ).toBe( true );
		expect( prefScope.isDone() ).toBe( false );
		expect( hasConnectionsOpenPreference( getState() ) ).toBe( false );
		expect( hasListsOpenPreference( getState() ) ).toBe( false );
		expect( hasTagsOpenPreference( getState() ) ).toBe( false );

		const savedFalseStore = createTestStore( {
			remoteValues: {
				'reader-sidebar-connections-open': false,
				'reader-sidebar-lists-open': false,
				'reader-sidebar-tags-open': false,
			},
		} );
		expect( hasConnectionsOpenPreference( savedFalseStore.getState() ) ).toBe( true );
		expect( hasListsOpenPreference( savedFalseStore.getState() ) ).toBe( true );
		expect( hasTagsOpenPreference( savedFalseStore.getState() ) ).toBe( true );
	} );
} );
