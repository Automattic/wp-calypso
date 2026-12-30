/**
 * @vitest-environment jsdom
 */
import { subscribeUnseenCount } from '@automattic/notifications/src/app/client';
import { screen, waitFor, within } from '@testing-library/react';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import Notifications from '../index';
import type { ReactNode } from 'react';

vi.mock( import( '@automattic/calypso-config' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag: string ) =>
		flag === 'notifications/redesign' || actual.isEnabled( flag );
	const config = Object.assign( ( key: string ) => actual.default( key ), actual.default, {
		isEnabled,
	} );
	return { ...actual, default: config as typeof actual.default, isEnabled };
} );

vi.mock( '@automattic/notifications/src/app/client', () => ( {
	subscribeUnseenCount: vi.fn( () => () => {} ),
} ) );

vi.mock( '@automattic/notifications/src/app', () => ( {
	default: ( { features }: { features: { viewSettings?: boolean } } ): ReactNode =>
		features.viewSettings ? 'Simplified list' : 'Detailed list',
} ) );

const renderNotifications = ( { path, isShowing }: { path: string; isShowing: boolean } ) =>
	renderWithProvider( <Notifications isShowing={ isShowing } checkToggle={ () => {} } />, {
		initialState: { route: { path: { current: path } } },
		reducers: { route: routeReducer },
	} );

describe( 'Notifications', () => {
	it( 'shows the simplified list in the panel', async () => {
		renderNotifications( { path: '/home', isShowing: true } );

		await waitFor( () => expect( screen.getByText( 'Simplified list' ) ).toBeVisible() );
	} );

	it( 'shows the simplified list on the Reader page', async () => {
		const { container } = renderNotifications( {
			path: '/reader/notifications',
			isShowing: true,
		} );

		// The panel renders in a popover, outside the container.
		expect( await within( container ).findByText( 'Simplified list' ) ).toBeVisible();
	} );

	// Whoever starts the shared client first sets its options, and the bell starts it before the panel.
	it( 'asks for the note context the simplified list needs while the panel is closed', async () => {
		renderNotifications( { path: '/home', isShowing: false } );

		await waitFor( () =>
			expect( subscribeUnseenCount ).toHaveBeenCalledWith(
				expect.anything(),
				expect.any( Function ),
				undefined,
				{ includeNoteContext: true }
			)
		);
	} );
} );
