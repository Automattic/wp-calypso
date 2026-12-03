/** @vitest-environment jsdom */
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { POLL_INTERVAL_MS } from '../../hooks/use-bundle-plugin-install';
import BundleAddOnCard from '../bundle-add-on-card';
import type { PluginAddOnMeta } from '@automattic/data-stores';

vi.mock( 'wpcom-proxy-request', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@automattic/data-stores/src/add-ons', async () => ( {
	...( await vi.importActual( '@automattic/data-stores/src/add-ons' ) ),
	useAddOnPurchaseStatus: vi.fn( () => ( {
		available: false,
		reason: 'included',
		text: 'Included in your plan',
	} ) ),
} ) );

const SITE_ID = 123;

const addOnMeta: PluginAddOnMeta = {
	addOnSlug: 'woocommerce-bookings-add-on',
	pluginSlug: 'woocommerce-bookings',
	featureSlugs: [ 'woo-bundle-extensions' ],
	name: 'WooCommerce Bookings',
	description: 'Let customers book appointments.',
	// The card must show the plan inclusion in place of this cost.
	displayCost: '$10/month',
};

const corePlugin = ( status: 'active' | 'inactive' ) => ( {
	plugin: 'woocommerce-bookings/woocommerce-bookings',
	status,
	name: 'WooCommerce Bookings',
} );

/**
 * Mocks the two requests the card makes. Each plugins request returns the value of `sitePlugins`
 * at the time of the request, so a test changes the site's plugins by reassigning it.
 */
let sitePlugins: unknown[] = [];
const mockRequests = ( {
	install = () => Promise.resolve( { status: 'installed', slug: 'woocommerce-bookings' } ),
}: {
	install?: () => Promise< unknown >;
} = {} ) => {
	( wpcomRequest as Mock ).mockImplementation( ( params: { method?: string } ) => {
		if ( params.method === 'POST' ) {
			return install();
		}
		return Promise.resolve( sitePlugins );
	} );
};

const installRequests = () =>
	( wpcomRequest as Mock ).mock.calls.filter( ( [ params ] ) => params.method === 'POST' );

const renderCard = () =>
	renderWithProvider(
		<BundleAddOnCard addOnMeta={ addOnMeta } siteId={ SITE_ID } highlightFeatured />
	);

describe( 'BundleAddOnCard', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		sitePlugins = [];
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'shows the plan inclusion in place of the price', async () => {
		mockRequests();

		renderCard();

		expect( await screen.findByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( screen.getByText( 'Included in your plan' ) ).toBeVisible();
		expect( screen.getByText( 'Powered by WooCommerce' ) ).toBeVisible();
		expect( screen.queryByText( '$10/month' ) ).not.toBeInTheDocument();
	} );

	it( 'shows "Installed" and no Install button for an installed plugin that is inactive', async () => {
		sitePlugins = [ corePlugin( 'inactive' ) ];
		mockRequests();

		renderCard();

		expect( await screen.findByText( 'Installed' ) ).toBeVisible();
		expect( screen.queryByText( 'Included in your plan' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
	} );

	it( 'sends one install request for the plugin slug and records the click', async () => {
		mockRequests();

		renderCard();
		await userEvent.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () => expect( installRequests() ).toHaveLength( 1 ) );
		expect( installRequests()[ 0 ][ 0 ] ).toEqual( {
			path: `/sites/${ SITE_ID }/woo-bundle-extensions/woocommerce-bookings`,
			apiNamespace: 'wpcom/v2',
			method: 'POST',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_add_ons_bundle_install_click', {
			plugin_slug: 'woocommerce-bookings',
		} );
	} );

	it( 'shows "Installed" after an `installed` response', async () => {
		mockRequests();

		renderCard();
		await userEvent.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		expect( await screen.findByText( 'Installed' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows "Installed" after an `in_progress` response once a poll finds the plugin', async () => {
		vi.useFakeTimers();
		const installResponse = Promise.resolve( {
			status: 'in_progress',
			slug: 'woocommerce-bookings',
		} );
		mockRequests( { install: () => installResponse } );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );
		// Let the install request settle first, so only a poll can see the plugin.
		await act( async () => {
			await installResponse;
		} );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);
		expect( screen.queryByText( 'Installed' ) ).not.toBeInTheDocument();

		sitePlugins = [ corePlugin( 'active' ) ];
		act( () => {
			vi.advanceTimersByTime( POLL_INTERVAL_MS );
		} );

		expect( await screen.findByText( 'Installed' ) ).toBeVisible();
	} );

	it( 'shows the error message and the button again after a 403 response', async () => {
		mockRequests( {
			install: () =>
				Promise.reject( {
					statusCode: 403,
					error: 'woo_bundle_not_available',
					message: 'This extension is not available for this site.',
				} ),
		} );

		const { container } = renderCard();
		await userEvent.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		// Query the notice itself: the notice also announces its message in a live region.
		await waitFor( () =>
			expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
				'This extension is not available for this site.'
			)
		);
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
	} );
} );
