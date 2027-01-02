/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import preferences from 'calypso/state/preferences/reducer';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import MigrateSubscribersModal from '../migrate-subscribers-modal';

vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( {
	default: vi.fn( () => false ),
} ) );

const createSite = ( ID: number, name: string, slug: string, overrides: object = {} ) => ( {
	ID,
	name,
	slug,
	URL: `https://${ slug }`,
	visible: true,
	site_owner: 42,
	options: { wpcom_admin_interface: 'calypso' },
	...overrides,
} );

const targetSite = createSite( 259853795, 'Target Jetpack Site', 'target.example.com', {
	jetpack: true,
} );
const ownedSimpleSite = createSite( 55205124, 'Old Simple Blog', 'oldsimple.wordpress.com', {
	URL: targetSite.URL,
	options: { unmapped_url: 'https://oldsimple.wordpress.com' },
} );

const mockMeSites = ( status: number, body: object ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/me/sites' )
		.query( ( query ) => query.site_visibility === 'all' && query.include_a8c_owned === 'false' )
		.reply( status, body );

function renderModal( sites = [ targetSite ] ) {
	const migrateSubscribersCallback = vi.fn();
	const items = Object.fromEntries( sites.map( ( site ) => [ site.ID, site ] ) );

	renderWithProvider(
		<MigrateSubscribersModal
			isVisible
			onClose={ vi.fn() }
			migrateSubscribersCallback={ migrateSubscribersCallback }
		/>,
		{
			initialState: {
				currentUser: {
					id: 42,
					user: { ID: 42, site_count: 4, visible_site_count: 4, primary_blog: targetSite.ID },
					capabilities: {},
				},
				sites: {
					items,
					requestingAll: false,
					hasAllSitesList: true,
					domains: { items: {}, requesting: {} },
					plans: {},
				},
				ui: { selectedSiteId: targetSite.ID },
				preferences: { remoteValues: {} },
			},
			reducers: { ui, preferences },
			queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
		}
	);

	return { migrateSubscribersCallback };
}

describe( 'MigrateSubscribersModal', () => {
	afterEach( () => {
		nock.cleanAll();
		vi.clearAllMocks();
	} );

	test( 'fetches owned Simple sites on Jetpack Cloud, filters ineligible sites, and migrates', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const user = userEvent.setup();
		const scope = mockMeSites( 200, {
			sites: [
				createSite( 55205126, 'Deleted Blog', 'deleted.wordpress.com', { is_deleted: true } ),
				targetSite,
				createSite( 99999999, 'Someone Else Blog', 'other.wordpress.com', { site_owner: 777 } ),
				ownedSimpleSite,
				createSite( 55205125, 'Second Simple Blog', 'secondsimple.wordpress.com' ),
			],
		} );

		const { migrateSubscribersCallback } = renderModal();

		expect( await screen.findByText( 'Old Simple Blog' ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
		expect( screen.getByText( 'oldsimple.wordpress.com' ) ).toBeVisible();

		await user.click( screen.getByText( 'Old Simple Blog' ) );
		await user.click( screen.getByText( 'Second Simple Blog' ) );
		await user.click( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Confirm subscriber move' } ) );

		expect( migrateSubscribersCallback ).toHaveBeenCalledTimes( 1 );
		expect( migrateSubscribersCallback ).toHaveBeenCalledWith( 55205125 );
	} );

	test( 'uses Redux sites without calling /me/sites outside Jetpack Cloud', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( false );
		const user = userEvent.setup();
		const unexpectedScope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );

		const { migrateSubscribersCallback } = renderModal( [
			targetSite,
			ownedSimpleSite,
			createSite( 55205125, 'Second Redux Blog', 'secondredux.wordpress.com' ),
		] );

		await user.click( screen.getByText( 'Old Simple Blog' ) );
		await user.click( screen.getByText( 'Second Redux Blog' ) );
		await user.click( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Confirm subscriber move' } ) );

		expect( migrateSubscribersCallback ).toHaveBeenCalledWith( 55205125 );
		expect( unexpectedScope.isDone() ).toBe( false );
	} );

	test( 'shows an error notice instead of Redux sites when /me/sites fails, and recovers on retry', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const user = userEvent.setup();
		const failScope = mockMeSites( 500, { error: 'server_error', message: 'Failed' } );

		renderModal( [
			targetSite,
			createSite( 259853796, 'Second Jetpack Site', 'second.example.com', { jetpack: true } ),
		] );

		const dialog = screen.getByRole( 'dialog' );
		expect( await within( dialog ).findByText( 'We couldn’t load your sites.' ) ).toBeVisible();
		expect( failScope.isDone() ).toBe( true );
		expect( screen.queryByText( 'Second Jetpack Site' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) ).toBeDisabled();

		const retryScope = mockMeSites( 200, { sites: [ targetSite, ownedSimpleSite ] } );
		await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( await screen.findByText( 'Old Simple Blog' ) ).toBeVisible();
		expect( retryScope.isDone() ).toBe( true );
		expect( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) ).toBeEnabled();
	} );
} );
