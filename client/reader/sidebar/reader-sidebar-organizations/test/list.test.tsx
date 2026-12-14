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
import ReaderSidebarOrganizationsList from '../list';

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

vi.mock( 'calypso/reader/data/seen-posts', () => ( {
	useSeenPostsPreferenceEnabled: () => true,
	useMarkAllAsSeenMutation: () => ( { mutate: vi.fn() } ),
} ) );

vi.mock( 'calypso/reader/data/site-subscriptions/use-unsubscribe-with-undo', () => ( {
	useUnsubscribeWithUndo: () => vi.fn(),
} ) );

let mockOrgSites: Record< number, Partial< SiteSubscriptionItem >[] > = {};
vi.mock( 'calypso/reader/data/site-subscriptions', () => ( {
	useOrganizationSiteSubscriptions: ( orgId: number ) => mockOrgSites[ orgId ] ?? [],
	useOrganizationFeedsInfo: () => ( { unseenCount: 0, feedIds: [], feedUrls: [] } ),
} ) );

function getRegionSiteHrefs( region: HTMLElement ): string[] {
	return within( region )
		.getAllByRole( 'link' )
		.map( ( link ) => link.getAttribute( 'href' ) ?? '' );
}

describe( 'ReaderSidebarOrganizationsList sorting', () => {
	afterEach( () => {
		mockOrgSites = {};
		vi.clearAllMocks();
	} );

	test( 'switches an organization dropdown to Alphabetical without affecting other organizations', async () => {
		const user = userEvent.setup();
		mockOrgSites = {
			1: [
				{
					ID: 1,
					feed_ID: 101,
					name: 'Zeta P2',
					URL: 'https://zeta.wordpress.com',
					feed_URL: 'https://zeta.wordpress.com/feed',
				},
				{
					ID: 2,
					feed_ID: 102,
					name: 'Alpha P2',
					URL: 'https://alpha.wordpress.com',
					feed_URL: 'https://alpha.wordpress.com/feed',
				},
			],
			2: [
				{
					ID: 3,
					feed_ID: 201,
					name: 'Omega P2',
					URL: 'https://omega.wordpress.com',
					feed_URL: 'https://omega.wordpress.com/feed',
				},
				{
					ID: 4,
					feed_ID: 202,
					name: 'Beta P2',
					URL: 'https://beta.wordpress.com',
					feed_URL: 'https://beta.wordpress.com/feed',
				},
			],
		};

		renderWithProvider(
			<>
				<ReaderSidebarOrganizationsList
					organization={ { id: 1, title: 'Automattic', slug: 'a8c', sites_count: 2 } }
					path="/reader"
				/>
				<ReaderSidebarOrganizationsList
					organization={ { id: 2, title: 'P2', slug: 'p2', sites_count: 2 } }
					path="/reader"
				/>
			</>,
			{
				initialState: { readerUi: { sidebar: { openOrganizations: [ 1, 2 ] } } },
				reducers: { preferences, readerUi },
			}
		);

		const [ firstHeaderMenu ] = screen.getAllByRole( 'button', { name: 'More actions' } );
		await user.click( firstHeaderMenu );
		await user.click( screen.getByRole( 'menuitemradio', { name: 'Alphabetical' } ) );

		const [ firstOrgRegion, secondOrgRegion ] = screen.getAllByRole( 'region' );
		expect( getRegionSiteHrefs( firstOrgRegion ) ).toEqual( [
			'/reader/feeds/102',
			'/reader/feeds/101',
		] );
		expect( getRegionSiteHrefs( secondOrgRegion ) ).toEqual( [
			'/reader/feeds/201',
			'/reader/feeds/202',
		] );
	} );
} );
