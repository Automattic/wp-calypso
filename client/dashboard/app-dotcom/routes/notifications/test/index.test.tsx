/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
	RouterProvider,
	createMemoryHistory,
	createRouter,
	type RouterHistory,
} from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi, type Mock } from 'vitest';
import { AnalyticsProvider } from '../../../../app/analytics';
import { AuthContext } from '../../../../app/auth';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from '../../../../app/context';
import { createNotificationsRoutes } from '../../../../app/router/notifications';
import { rootRoute } from '../../../../app/router/root';
import type { User } from '@automattic/api-core';
import type { ReactNode } from 'react';

type InboxProps = {
	filterName: string | undefined;
	setFilterName: ( filterName: string ) => void;
	selectedNoteId: string | undefined;
	setSelectedNoteId: ( noteId: string | undefined ) => void;
	onViewSettings: () => void;
	onFirstLoad?: ( result: 'loaded' | 'failed' ) => void;
	renderLayout: ( panes: { list: ReactNode; detail: ReactNode } ) => ReactNode;
};

const feedbackNotice = vi.hoisted( () => ( { isEnabled: true } ) );
// A first load the mock inbox reports as soon as it renders, before the page consumes its params.
const firstLoad = vi.hoisted( () => ( { result: undefined as 'loaded' | 'failed' | undefined } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	const isEnabled = ( flag: string ) =>
		flag === 'dashboard/notifications-feedback-notice'
			? feedbackNotice.isEnabled
			: actual.isEnabled( flag );
	return {
		...actual,
		default: Object.assign( ( key: string ) => actual.default( key ), actual.default, {
			isEnabled,
		} ),
		isEnabled,
	};
} );

// The inbox starts a notifications client that polls the API and opens a websocket.
// Like the real one, it leaves closing the open note on a tab change to the page.
vi.mock( '@automattic/notifications/src/inbox', () => ( {
	default: ( {
		filterName = 'all',
		setFilterName,
		selectedNoteId,
		setSelectedNoteId,
		onViewSettings,
		onFirstLoad,
		renderLayout,
	}: InboxProps ) => {
		if ( firstLoad.result ) {
			const { result } = firstLoad;
			firstLoad.result = undefined;
			onFirstLoad?.( result );
		}
		return renderLayout( {
			list: (
				<>
					{ [ 'all', 'unread', 'comments' ].map( ( name ) => (
						<button key={ name } onClick={ () => setFilterName( name ) }>
							{ `Show ${ name }` }
						</button>
					) ) }
					<button onClick={ () => setSelectedNoteId( selectedNoteId === '42' ? '43' : '42' ) }>
						{ `Open a note from ${ filterName }` }
					</button>
					<button onClick={ onViewSettings }>Settings</button>
					<button onClick={ () => onFirstLoad?.( 'failed' ) }>Fail the first load</button>
				</>
			),
			detail: selectedNoteId && selectedNoteId !== '999' && (
				<button onClick={ () => setSelectedNoteId( undefined ) }>
					{ `Close note ${ selectedNoteId }` }
				</button>
			),
		} );
	},
} ) );

/**
 * The shared test setup stubs matchMedia to never match, which this page reads as a wide screen.
 * `useMediaQuery` caches each MediaQueryList, so a narrow screen is set on the lists already handed out.
 */
const mediaQueryLists: { matches: boolean }[] = [];
let isNarrowScreen = false;

function trackMediaQueryLists() {
	const matchMedia = ( window.matchMedia as Mock ).getMockImplementation();
	( window.matchMedia as Mock ).mockImplementation( ( query: string ) => {
		const mediaQueryList = matchMedia?.( query );
		mediaQueryList.matches = isNarrowScreen;
		mediaQueryLists.push( mediaQueryList );
		return mediaQueryList;
	} );
}

function setNarrowScreen( isNarrow: boolean ) {
	isNarrowScreen = isNarrow;
	mediaQueryLists.forEach( ( mediaQueryList ) => {
		mediaQueryList.matches = isNarrow;
	} );
}

const recordTracksEvent = vi.fn();

async function renderRouter( history: RouterHistory ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/me/sites' )
		.query( true )
		.reply( 200, { sites: [] } );

	const router = createRouter( {
		routeTree: rootRoute.addChildren( createNotificationsRoutes() ),
		history,
		context: { config: APP_CONTEXT_DEFAULT_CONFIG },
	} );

	// The route loads the page lazily. Load it first, so no test spends its wait on the import.
	await router.load();

	await act( async () => {
		render(
			<QueryClientProvider client={ new QueryClient() }>
				<AppProvider config={ APP_CONTEXT_DEFAULT_CONFIG }>
					<AnalyticsProvider client={ { recordTracksEvent, recordPageView: vi.fn() } }>
						<AuthContext.Provider value={ { user: { ID: 1 } as User, logout: vi.fn() } }>
							<RouterProvider router={ router } />
						</AuthContext.Provider>
					</AnalyticsProvider>
				</AppProvider>
			</QueryClientProvider>
		);
	} );

	return router;
}

/**
 * Renders the page at the given addresses, on the last one.
 */
function renderNotifications( ...initialPaths: string[] ) {
	return renderRouter( createMemoryHistory( { initialEntries: initialPaths } ) );
}

/**
 * Renders the page as the panel's "Open full view" opens it, with the panel's open note handed over.
 */
function renderHandedOffNote( noteId: string ) {
	const history = createMemoryHistory( { initialEntries: [ '/notifications' ] } );
	history.replace( '/notifications', { notificationsNoteId: noteId } );
	return renderRouter( history );
}

describe( '<Notifications>', () => {
	beforeAll( trackMediaQueryLists );

	afterEach( () => {
		recordTracksEvent.mockClear();
		firstLoad.result = undefined;
		setNarrowScreen( false );
		feedbackNotice.isEnabled = true;
	} );

	test( 'shows every notification by default', async () => {
		await renderNotifications( '/notifications' );

		expect( await screen.findByRole( 'button', { name: 'Open a note from all' } ) ).toBeVisible();
	} );

	test( 'leaves the heading to the list, with no page header of its own', async () => {
		await renderNotifications( '/notifications' );

		await screen.findByRole( 'button', { name: 'Open a note from all' } );
		expect( screen.queryByRole( 'heading', { name: 'Notifications' } ) ).not.toBeInTheDocument();
	} );

	test( 'opens the notification settings from the list', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications?filter=comments' );

		await user.click( await screen.findByRole( 'button', { name: 'Settings' } ) );

		await waitFor( () => expect( router.state.location.href ).toBe( '/me/notifications' ) );
	} );

	test( 'keeps the chosen tab in the address', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications' );

		await user.click( await screen.findByRole( 'button', { name: 'Show comments' } ) );

		expect(
			await screen.findByRole( 'button', { name: 'Open a note from comments' } )
		).toBeVisible();
		expect( router.state.location.href ).toBe( '/notifications?filter=comments' );
	} );

	test( 'drops the tab from the address when going back to every notification', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications?filter=unread' );

		await user.click( await screen.findByRole( 'button', { name: 'Show all' } ) );

		expect( await screen.findByRole( 'button', { name: 'Open a note from all' } ) ).toBeVisible();
		expect( router.state.location.href ).toBe( '/notifications' );
	} );

	test( 'opens on the tab an address asks for', async () => {
		await renderNotifications( '/notifications?filter=comments' );

		expect(
			await screen.findByRole( 'button', { name: 'Open a note from comments' } )
		).toBeVisible();
	} );

	test( 'closes the open note and keeps the new tab when the tab changes', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications' );

		await user.click( await screen.findByRole( 'button', { name: 'Open a note from all' } ) );
		await screen.findByRole( 'button', { name: 'Close note 42' } );
		await user.click( screen.getByRole( 'button', { name: 'Show comments' } ) );

		await waitFor( () =>
			expect( router.state.location.href ).toBe( '/notifications?filter=comments' )
		);
		expect( screen.queryByRole( 'button', { name: /Close note/ } ) ).not.toBeInTheDocument();
	} );

	test( 'goes back past the tabs looked at, to the page before', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications?filter=likes', '/notifications' );

		await user.click( await screen.findByRole( 'button', { name: 'Show comments' } ) );
		await screen.findByRole( 'button', { name: 'Open a note from comments' } );
		await user.click( screen.getByRole( 'button', { name: 'Show unread' } ) );
		await screen.findByRole( 'button', { name: 'Open a note from unread' } );

		act( () => router.history.back() );

		expect( await screen.findByRole( 'button', { name: 'Open a note from likes' } ) ).toBeVisible();
		expect( router.state.location.href ).toBe( '/notifications?filter=likes' );
	} );

	test( 'opens a note without changing the address', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications?filter=unread' );

		await user.click( await screen.findByRole( 'button', { name: 'Open a note from unread' } ) );

		expect( await screen.findByRole( 'button', { name: 'Close note 42' } ) ).toBeVisible();
		expect( router.state.location.href ).toBe( '/notifications?filter=unread' );
	} );

	test( 'shows the note the panel hands over, and forgets it for a reload', async () => {
		const router = await renderHandedOffNote( '42' );

		expect( await screen.findByRole( 'button', { name: 'Close note 42' } ) ).toBeVisible();
		await waitFor( () =>
			expect( router.state.location.state.notificationsNoteId ).toBeUndefined()
		);
	} );

	test( 'shows the note an address names once, and takes it out of the address', async () => {
		const router = await renderNotifications( '/notifications?filter=unread&note=42' );

		expect( await screen.findByRole( 'button', { name: 'Close note 42' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Open a note from unread' } ) ).toBeVisible();
		await waitFor( () =>
			expect( router.state.location.href ).toBe( '/notifications?filter=unread' )
		);
	} );

	test( 'ignores an address that names a note in a form the panel never writes', async () => {
		const router = await renderNotifications( '/notifications?note=00042' );

		expect(
			await screen.findByRole( 'heading', { name: 'No notification selected' } )
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /Close note/ } ) ).not.toBeInTheDocument();
		await waitFor( () => expect( router.state.location.href ).toBe( '/notifications' ) );
	} );

	test( 'says that no notification is selected until one is opened', async () => {
		const user = userEvent.setup();
		await renderNotifications( '/notifications' );

		expect(
			await screen.findByRole( 'heading', { name: 'No notification selected' } )
		).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Open a note from all' } ) );

		await screen.findByRole( 'button', { name: 'Close note 42' } );
		expect(
			screen.queryByRole( 'heading', { name: 'No notification selected' } )
		).not.toBeInTheDocument();
	} );

	test( 'does not say that no notification is selected while a handed-over note loads', async () => {
		await renderHandedOffNote( '999' );

		await screen.findByRole( 'button', { name: 'Open a note from all' } );
		expect(
			screen.queryByRole( 'heading', { name: 'No notification selected' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows only the list on a narrow screen with no notification open', async () => {
		setNarrowScreen( true );
		await renderNotifications( '/notifications' );

		expect( await screen.findByRole( 'button', { name: 'Open a note from all' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'No notification selected' } )
		).not.toBeInTheDocument();
	} );

	test( 'keeps a page heading on a narrow screen while a notification covers the list', async () => {
		setNarrowScreen( true );
		await renderHandedOffNote( '42' );

		await screen.findByRole( 'button', { name: 'Close note 42' } );
		expect(
			screen.getByRole( 'heading', { name: 'Notifications', level: 1 } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Open a note from all' } )
		).not.toBeInTheDocument();
	} );

	test( 'keeps the list behind the open note on a narrow screen, for its focus to return to', async () => {
		setNarrowScreen( true );
		const user = userEvent.setup();
		await renderHandedOffNote( '42' );

		await screen.findByRole( 'button', { name: 'Close note 42' } );
		const hiddenListButton = screen.getByRole( 'button', {
			name: 'Open a note from all',
			hidden: true,
		} );
		expect( hiddenListButton ).not.toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Close note 42' } ) );

		expect( await screen.findByRole( 'button', { name: 'Open a note from all' } ) ).toBe(
			hiddenListButton
		);
		expect( hiddenListButton ).toBeVisible();
	} );

	test( 'closes the open note', async () => {
		const user = userEvent.setup();
		await renderHandedOffNote( '42' );

		await user.click( await screen.findByRole( 'button', { name: 'Close note 42' } ) );

		expect(
			await screen.findByRole( 'heading', { name: 'No notification selected' } )
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /Close note/ } ) ).not.toBeInTheDocument();
	} );

	test( 'says that the page is a work in progress', async () => {
		await renderNotifications( '/notifications' );

		expect( await screen.findByText( 'This page is a work in progress' ) ).toBeVisible();
	} );

	test( 'leaves out the work in progress notice where its flag is off', async () => {
		feedbackNotice.isEnabled = false;
		await renderNotifications( '/notifications' );

		expect( await screen.findByRole( 'button', { name: 'Show all' } ) ).toBeVisible();
		expect( screen.queryByText( 'This page is a work in progress' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: /Leave feedback/ } ) ).not.toBeInTheDocument();
	} );

	test( 'links to the feedback post in a new tab and records the click', async () => {
		const user = userEvent.setup();
		await renderNotifications( '/notifications' );

		const feedbackLink = await screen.findByRole( 'link', { name: /Leave feedback/ } );
		expect( feedbackLink ).toHaveAttribute(
			'href',
			expect.stringMatching( /^https:\/\/wp\.me\// )
		);
		expect( feedbackLink ).toHaveAttribute( 'target', '_blank' );

		await user.click( feedbackLink );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_notifications_inbox_feedback_click'
		);
	} );

	test( 'explains why the bell sent the user here, and records the arrival once', async () => {
		const router = await renderNotifications(
			'/notifications?filter=unread&notifications_fallback=1'
		);

		expect( await screen.findByText( /couldn't open on the page you were on/ ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: /Learn about third-party cookies/ } )
		).toHaveAttribute( 'href', expect.stringContaining( '/support/third-party-cookies/' ) );
		await waitFor( () =>
			expect( router.state.location.href ).toBe( '/notifications?filter=unread' )
		);
		expect( screen.getByText( /couldn't open on the page you were on/ ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_notifications_fallback_arrival',
			{ surface: 'dashboard_page' }
		);
	} );

	test( 'records how the first load went for a user the bell sent here', async () => {
		const user = userEvent.setup();
		await renderNotifications( '/notifications?notifications_fallback=1' );

		await user.click( await screen.findByRole( 'button', { name: 'Fail the first load' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_notifications_fallback_load',
			{ surface: 'dashboard_page', result: 'failed' }
		);
	} );

	test( 'records the arrival before a first load that ended earlier', async () => {
		firstLoad.result = 'loaded';
		await renderNotifications( '/notifications?notifications_fallback=1' );

		await waitFor( () => expect( recordTracksEvent ).toHaveBeenCalledTimes( 2 ) );
		expect( recordTracksEvent.mock.calls.map( ( [ name ] ) => name ) ).toEqual( [
			'calypso_dashboard_notifications_fallback_arrival',
			'calypso_dashboard_notifications_fallback_load',
		] );
	} );

	test( 'shows no explanation and records nothing for other visits', async () => {
		const user = userEvent.setup();
		const router = await renderNotifications( '/notifications?notifications_fallback=yes' );

		await user.click( await screen.findByRole( 'button', { name: 'Fail the first load' } ) );

		expect( screen.queryByText( /couldn't open on the page you were on/ ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).not.toHaveBeenCalled();
		await waitFor( () => expect( router.state.location.href ).toBe( '/notifications' ) );
	} );

	test( 'takes the note and the marker out of the address together', async () => {
		const router = await renderNotifications(
			'/notifications?note=42&notifications_fallback=1&filter=comments'
		);

		expect( await screen.findByRole( 'button', { name: 'Close note 42' } ) ).toBeVisible();
		await waitFor( () =>
			expect( router.state.location.href ).toBe( '/notifications?filter=comments' )
		);
	} );
} );
