/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { Provider } from 'react-redux';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { vi } from 'vitest';
import { USER_SETTING_KEY } from 'calypso/state/preferences/constants';
import preferencesReducer from 'calypso/state/preferences/reducer';
import readerUiReducer from 'calypso/state/reader-ui/reducer';
import { SIDEBAR_PREFERENCE_KEYS } from 'calypso/state/reader-ui/sidebar/constants';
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

vi.mock( 'calypso/reader/stats', () => ( {
	recordAction: vi.fn(),
	recordGaEvent: vi.fn(),
	recordTrack: vi.fn(),
} ) );

const API_BASE = 'https://public-api.wordpress.com';

function renderConnections( {
	path = '/reader',
	remoteValues = {},
}: {
	path?: string;
	remoteValues?: Record< string, unknown >;
} = {} ) {
	const rootReducer = combineReducers( {
		currentUser: ( state = { id: 123 } ) => state,
		preferences: preferencesReducer,
		readerUi: readerUiReducer,
	} );
	const store = createStore(
		rootReducer,
		{
			currentUser: { id: 123 },
			preferences: {
				localValues: {},
				remoteValues,
				fetching: false,
				saving: false,
				lastFetchedTimestamp: Date.now(),
				lastSaveError: null,
			},
		},
		applyMiddleware( thunkMiddleware )
	);
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );

	return render(
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<ul>
					<ReaderSidebarConnections path={ path } />
				</ul>
			</Provider>
		</QueryClientProvider>
	);
}

describe( 'ReaderSidebarConnections toggle persistence', () => {
	afterEach( () => {
		nock.cleanAll();
	} );

	test( 'restores open state from account preferences and saves collapsing back to preferences', async () => {
		const user = userEvent.setup();
		const saveScope = nock( API_BASE )
			.post( '/rest/v1.1/me/preferences', {
				[ USER_SETTING_KEY ]: { [ SIDEBAR_PREFERENCE_KEYS.connections ]: false },
			} )
			.reply( 200, {
				[ USER_SETTING_KEY ]: { [ SIDEBAR_PREFERENCE_KEYS.connections ]: false },
			} );

		renderConnections( {
			path: '/reader/connections',
			remoteValues: { [ SIDEBAR_PREFERENCE_KEYS.connections ]: true },
		} );

		expect( screen.getByRole( 'button', { name: 'Collapse menu' } ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Collapse menu' } ) );

		expect( screen.getByRole( 'button', { name: 'Expand menu' } ) ).toBeVisible();
		await waitFor( () => expect( saveScope.isDone() ).toBe( true ) );
	} );
} );
