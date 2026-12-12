/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { applyMiddleware, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { vi } from 'vitest';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import readerUiReducer from 'calypso/state/reader-ui/reducer';
import initialReducer from 'calypso/state/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderSidebarConnections from '../index';

vi.mock( '@automattic/api-queries', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/api-queries' ) >();
	return {
		...actual,
		useConnectionsQuery: () => ( { data: { connections: [] }, isSuccess: true, isError: false } ),
		useMastodonConnectionsQuery: () => ( {
			data: { connections: [] },
			isSuccess: true,
			isError: false,
		} ),
		useFediverseConnectionsQuery: () => ( {
			data: { connections: [] },
			isSuccess: true,
			isError: false,
		} ),
	};
} );

vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: () => ( { type: 'MOCK_TRACKS_EVENT' } ),
} ) );

const API_BASE = 'https://public-api.wordpress.com';

function renderConnections( {
	path = '/reader',
	remoteValues = {},
}: {
	path?: string;
	remoteValues?: Record< string, unknown > | null;
} = {} ) {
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
				remoteValues,
				fetching: false,
				saving: false,
				lastFetchedTimestamp: remoteValues ? Date.now() : false,
				lastSaveError: null,
			},
		},
		applyMiddleware( thunkMiddleware )
	);

	return {
		store,
		...renderWithProvider(
			<ul>
				<ReaderSidebarConnections path={ path } />
			</ul>,
			{ store }
		),
	};
}

describe( 'ReaderSidebarConnections toggle persistence', () => {
	afterEach( () => {
		nock.cleanAll();
	} );

	test( 'restores open state on unrelated routes from account preferences and saves collapsing', async () => {
		const user = userEvent.setup();
		const saveScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { 'reader-sidebar-connections-open': false },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { 'reader-sidebar-connections-open': false },
			} );

		renderConnections( {
			path: '/reader',
			remoteValues: { 'reader-sidebar-connections-open': true },
		} );

		expect( screen.getByRole( 'button', { name: 'Collapse menu' } ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Collapse menu' } ) );

		expect( screen.getByRole( 'button', { name: 'Expand menu' } ) ).toBeVisible();
		await waitFor( () => expect( saveScope.isDone() ).toBe( true ) );
	} );

	test( 'keeps Social feeds collapsed on connections routes when saved closed', () => {
		renderConnections( {
			path: '/reader/connections',
			remoteValues: { 'reader-sidebar-connections-open': false },
		} );

		expect( screen.getByRole( 'button', { name: 'Expand menu' } ) ).toBeVisible();
	} );

	test( 'auto-opens Social feeds locally on connections routes when no preference is saved', async () => {
		const prefScope = nock( API_BASE ).post( '/rest/v1.1/me/preferences' ).reply( 200, {} );

		const { store } = renderConnections( {
			path: '/reader/connections',
			remoteValues: {},
		} );

		expect( screen.getByRole( 'button', { name: 'Collapse menu' } ) ).toBeVisible();
		await Promise.resolve();
		expect( store.getState().preferences.localValues ).toEqual( {} );
		expect( prefScope.isDone() ).toBe( false );
	} );
} );
