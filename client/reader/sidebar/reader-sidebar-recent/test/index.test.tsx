/**
 * @vitest-environment jsdom
 */
import { SiteSubscriptionItem } from '@automattic/data-stores/src/reader/types';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import preferences from 'calypso/state/preferences/reducer';
import readerUi from 'calypso/state/reader-ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderSidebarRecent from '../index';

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: Object.assign( vi.fn(), { replace: vi.fn() } ),
} ) );

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: {
		req: {
			put: vi.fn( ( _path, payload ) => Promise.resolve( payload ) ),
		},
	},
} ) );

vi.mock( 'calypso/reader/stats', () => ( {
	buildReaderTracksEventProps: vi.fn( ( props ) => props ),
	recordAction: vi.fn(),
	recordGaEvent: vi.fn(),
} ) );

let mockSeenPostsUiEnabled = true;
vi.mock( 'calypso/reader/data/seen-posts', () => ( {
	useSeenPostsPreferenceEnabled: () => mockSeenPostsUiEnabled,
	useMarkAllAsSeenMutation: () => ( { mutate: vi.fn() } ),
} ) );

let mockSubscribedSites: Partial< SiteSubscriptionItem >[] = [];
let mockSubscribedFeedsInfo = { unseenCount: 0, feedIds: [], feedUrls: [] };
vi.mock( 'calypso/reader/data/site-subscriptions', () => ( {
	useSubscribedSites: () => mockSubscribedSites,
	useSubscribedFeedsInfo: () => mockSubscribedFeedsInfo,
} ) );

vi.mock( 'calypso/reader/data/site-subscriptions/use-unsubscribe-with-undo', () => ( {
	useUnsubscribeWithUndo: () => vi.fn(),
} ) );

function createSubscriptionItem(
	overrides: Partial< SiteSubscriptionItem > & { ID: number }
): Partial< SiteSubscriptionItem > {
	return {
		feed_ID: overrides.ID * 10,
		name: `Site ${ overrides.ID }`,
		URL: `https://site-${ overrides.ID }.example.com`,
		...overrides,
	};
}

function renderRecentDropdown(
	sites: Partial< SiteSubscriptionItem >[],
	initialState: Record< string, unknown > = {}
) {
	mockSubscribedSites = sites;
	return renderWithProvider(
		<ReaderSidebarRecent isOpen onClick={ vi.fn() } path="/reader" className="test-recent" />,
		{ initialState, reducers: { preferences, readerUi } }
	);
}

function getRenderedSiteLinks(): string[] {
	const region = screen.getByRole( 'region' );
	return within( region )
		.getAllByRole( 'link' )
		.map( ( link ) => link.getAttribute( 'href' ) ?? '' );
}

async function selectHeaderSortOption(
	user: ReturnType< typeof userEvent.setup >,
	label: 'Recent' | 'Alphabetical'
) {
	const [ headerMenuButton ] = screen.getAllByRole( 'button', { name: 'More actions' } );
	await user.click( headerMenuButton );
	await user.click( screen.getByRole( 'menuitemradio', { name: label } ) );
}

function getUnseenCount( container: HTMLElement ): HTMLElement | null {
	return container.querySelector( '.sidebar__expandable-title .a8c-count' );
}

describe( 'ReaderSidebarRecent unseen counts', () => {
	afterEach( () => {
		mockSubscribedSites = [];
		mockSubscribedFeedsInfo = { unseenCount: 0, feedIds: [], feedUrls: [] };
		mockSeenPostsUiEnabled = true;
	} );

	test( 'shows the total unseen count for the section, summed across all followed sites', () => {
		mockSubscribedFeedsInfo = { unseenCount: 8, feedIds: [], feedUrls: [] };

		const { container } = renderRecentDropdown( [
			createSubscriptionItem( { ID: 1, name: 'Alpha', unseen_count: 3 } ),
			createSubscriptionItem( { ID: 2, name: 'Beta', unseen_count: 5 } ),
		] );

		expect( getUnseenCount( container ) ).toHaveTextContent( '8' );
	} );

	test( 'shows no header count when there are no unseen posts', () => {
		const { container } = renderRecentDropdown( [
			createSubscriptionItem( { ID: 1, name: 'Alpha', unseen_count: 0 } ),
			createSubscriptionItem( { ID: 2, name: 'Beta' } ),
		] );

		expect( getUnseenCount( container ) ).toBeNull();
	} );

	test( 'renders a per-site unseen badge only for sites that have unseen posts', () => {
		renderRecentDropdown( [
			createSubscriptionItem( { ID: 1, name: 'Alpha', unseen_count: 4 } ),
			createSubscriptionItem( { ID: 2, name: 'Beta', unseen_count: 0 } ),
		] );

		const alphaRow = screen.getByRole( 'link', { name: /Alpha/ } ).closest( 'li' );
		const betaRow = screen.getByRole( 'link', { name: /Beta/ } ).closest( 'li' );

		expect( alphaRow?.querySelector( '.a8c-count' ) ).toHaveTextContent( '4' );
		expect( alphaRow?.querySelector( '.a8c-count' ) ).toHaveAccessibleName( '4 unread (30 days)' );
		expect( betaRow?.querySelector( '.a8c-count' ) ).toBeNull();
	} );

	test( 'hides unseen counts when seen posts UI is disabled', () => {
		mockSeenPostsUiEnabled = false;
		mockSubscribedFeedsInfo = { unseenCount: 8, feedIds: [], feedUrls: [] };

		const { container } = renderRecentDropdown( [
			createSubscriptionItem( { ID: 1, name: 'Alpha', unseen_count: 4 } ),
			createSubscriptionItem( { ID: 2, name: 'Beta', unseen_count: 4 } ),
		] );

		expect( getUnseenCount( container ) ).toBeNull();
		expect( container.querySelector( '.a8c-count' ) ).toBeNull();
	} );
} );

describe( 'ReaderSidebarRecent sorting', () => {
	const mixedSites = [
		createSubscriptionItem( { ID: 1, feed_ID: 10, name: 'Zebra', unseen_count: 2 } ),
		createSubscriptionItem( { ID: 2, feed_ID: 20, name: 'Mango', unseen_count: 1 } ),
		createSubscriptionItem( { ID: 3, feed_ID: 30, name: 'Banana', unseen_count: 0 } ),
		createSubscriptionItem( { ID: 4, feed_ID: 40, name: 'Oak', unseen_count: 3 } ),
		createSubscriptionItem( { ID: 5, feed_ID: 50, name: 'Apple', unseen_count: 4 } ),
		createSubscriptionItem( { ID: 6, feed_ID: 60, name: 'Cedar', unseen_count: 1 } ),
		createSubscriptionItem( { ID: 7, feed_ID: 70, name: 'Quince', unseen_count: 2 } ),
		createSubscriptionItem( { ID: 8, feed_ID: 80, name: 'Fig', unseen_count: 0 } ),
	];

	afterEach( () => {
		mockSubscribedSites = [];
		mockSubscribedFeedsInfo = { unseenCount: 0, feedIds: [], feedUrls: [] };
		mockSeenPostsUiEnabled = true;
		vi.clearAllMocks();
	} );

	test( 'shows all unread sites alphabetically when Alphabetical sort is selected', async () => {
		const user = userEvent.setup();
		renderRecentDropdown( mixedSites );

		await selectHeaderSortOption( user, 'Alphabetical' );

		// All 6 unread sites appear alphabetically even though count exceeds the 5-site Recent cutoff.
		expect( getRenderedSiteLinks() ).toEqual( [
			'/reader/recent/50',
			'/reader/recent/60',
			'/reader/recent/20',
			'/reader/recent/40',
			'/reader/recent/70',
			'/reader/recent/10',
		] );
		expect( screen.getByText( 'View more' ) ).toBeVisible();
	} );

	test( 'reveals all sites alphabetically via View more', async () => {
		const user = userEvent.setup();
		renderRecentDropdown( mixedSites, {
			preferences: { remoteValues: { 'reader-sidebar-site-sort-following': 'alphabetical' } },
		} );

		await user.click( screen.getByText( 'View more' ) );

		expect( getRenderedSiteLinks() ).toEqual( [
			'/reader/recent/50',
			'/reader/recent/30',
			'/reader/recent/60',
			'/reader/recent/80',
			'/reader/recent/20',
			'/reader/recent/40',
			'/reader/recent/70',
			'/reader/recent/10',
		] );
		expect( screen.getByText( 'View less' ) ).toBeVisible();
	} );

	test( 'keeps the currently selected read site visible in alphabetical order and hides View more when all sites are already shown', () => {
		const sites = [
			createSubscriptionItem( { ID: 1, feed_ID: 10, name: 'Zebra', unseen_count: 2 } ),
			createSubscriptionItem( { ID: 2, feed_ID: 20, name: 'Fig', unseen_count: 0 } ),
			createSubscriptionItem( { ID: 3, feed_ID: 30, name: 'Apple', unseen_count: 1 } ),
		];

		renderRecentDropdown( sites, {
			preferences: { remoteValues: { 'reader-sidebar-site-sort-following': 'alphabetical' } },
			readerUi: { sidebar: { selectedRecentSite: 20 } },
		} );

		expect( getRenderedSiteLinks() ).toEqual( [
			'/reader/recent/30',
			'/reader/recent/20',
			'/reader/recent/10',
		] );
		expect( screen.queryByText( 'View more' ) ).not.toBeInTheDocument();
	} );

	test( 'falls back to the first five sites alphabetically when seen posts UI is disabled', async () => {
		const user = userEvent.setup();
		mockSeenPostsUiEnabled = false;
		const sites = [
			createSubscriptionItem( { ID: 1, feed_ID: 10, name: 'Zebra', unseen_count: 2 } ),
			createSubscriptionItem( { ID: 2, feed_ID: 20, name: 'Delta', unseen_count: 0 } ),
			createSubscriptionItem( { ID: 3, feed_ID: 30, name: 'Alpha', unseen_count: 1 } ),
			createSubscriptionItem( { ID: 4, feed_ID: 40, name: 'Echo', unseen_count: 0 } ),
			createSubscriptionItem( { ID: 5, feed_ID: 50, name: 'Bravo', unseen_count: 0 } ),
			createSubscriptionItem( { ID: 6, feed_ID: 60, name: 'Charlie', unseen_count: 0 } ),
		];

		renderRecentDropdown( sites );

		await selectHeaderSortOption( user, 'Alphabetical' );

		expect( getRenderedSiteLinks() ).toEqual( [
			'/reader/recent/30',
			'/reader/recent/50',
			'/reader/recent/60',
			'/reader/recent/20',
			'/reader/recent/40',
		] );
		expect( screen.getByText( 'View more' ) ).toBeVisible();
	} );

	test( 'resets expanded View more state when switching back to Recent', async () => {
		const user = userEvent.setup();
		renderRecentDropdown( mixedSites, {
			preferences: { remoteValues: { 'reader-sidebar-site-sort-following': 'alphabetical' } },
		} );

		await user.click( screen.getByText( 'View more' ) );
		await selectHeaderSortOption( user, 'Recent' );

		expect( getRenderedSiteLinks() ).toEqual( [
			'/reader/recent/10',
			'/reader/recent/20',
			'/reader/recent/30',
			'/reader/recent/40',
			'/reader/recent/50',
		] );
		expect( screen.getByText( 'View more' ) ).toBeVisible();
	} );
} );
