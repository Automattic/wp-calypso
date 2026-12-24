/** @vitest-environment jsdom */
import { focusManager, QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { getSiteTransferStatusQueryKey } from 'calypso/landing/stepper/hooks/use-site-transfer-status-query';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import wpcom from 'calypso/lib/wp';
import { requestSite } from 'calypso/state/sites/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import {
	POLL_INTERVAL_MS,
	POLL_TIMEOUT_MS,
	TRANSFER_TIMEOUT_MS,
} from '../../hooks/use-bundle-plugin-install';
import BundleAddOnCard from '../bundle-add-on-card';
import type { PluginAddOnMeta } from '@automattic/data-stores';

vi.mock( 'wpcom-proxy-request', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
// The transfer status query reads through `calypso/lib/wp`, not `wpcom-proxy-request`.
vi.mock( 'calypso/lib/wp', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		req: {
			get: vi.fn(),
		},
	} )
);
vi.mock( 'calypso/state/sites/actions', async () => ( {
	...( await vi.importActual( 'calypso/state/sites/actions' ) ),
	requestSite: vi.fn( ( siteId: number ) => ( { type: 'TEST_REQUEST_SITE', siteId } ) ),
} ) );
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
	plugins = () => Promise.resolve( sitePlugins ),
}: {
	install?: () => Promise< unknown >;
	plugins?: () => Promise< unknown >;
} = {} ) => {
	( wpcomRequest as Mock ).mockImplementation( ( params: { method?: string } ) => {
		if ( params.method === 'POST' ) {
			return install();
		}
		return plugins();
	} );
};

const TRANSFER_ID = 456;

const STUCK_NOTICE =
	'Your site is taking longer than expected to get ready for this extension. Please contact support for help.';

let transferStatus = 'none';
let latestTransferId = TRANSFER_ID;
let isTransferStuck = false;

/**
 * Answers each transfer status request with the current values of `transferStatus`,
 * `latestTransferId` and `isTransferStuck`.
 */
const mockTransferStatus = () => {
	( wpcom.req.get as Mock ).mockImplementation( () =>
		Promise.resolve( {
			status: transferStatus,
			atomic_transfer_id: latestTransferId,
			is_stuck: isTransferStuck,
		} )
	);
};

const transferringResponse = ( nextTransferStatus: string ) => () => {
	transferStatus = nextTransferStatus;
	return Promise.resolve( {
		status: 'transferring',
		slug: 'woocommerce-bookings',
		transfer_id: TRANSFER_ID,
	} );
};

const elapse = async ( ms: number ) => {
	await act( async () => {
		await vi.advanceTimersByTimeAsync( ms );
	} );
};

const mockStuckTransfer = () => {
	isTransferStuck = true;
};

const focusWindow = async () => {
	focusManager.setFocused( false );
	focusManager.setFocused( true );
	await elapse( 1000 );
};

const installRequests = () =>
	( wpcomRequest as Mock ).mock.calls.filter( ( [ params ] ) => params.method === 'POST' );

const renderCard = ( queryClient = new QueryClient() ) =>
	renderWithProvider(
		<BundleAddOnCard addOnMeta={ addOnMeta } siteId={ SITE_ID } highlightFeatured />,
		{ queryClient }
	);

const stalledError = {
	statusCode: 409,
	code: 'woo_bundle_transfer_stalled',
	message: STUCK_NOTICE,
};

describe( 'BundleAddOnCard', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		sitePlugins = [];
		transferStatus = 'none';
		latestTransferId = TRANSFER_ID;
		isTransferStuck = false;
		mockTransferStatus();
	} );

	afterEach( () => {
		vi.useRealTimers();
		focusManager.setFocused( undefined );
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

	// The plugins endpoint answers a site that is not Atomic with this error.
	it( 'shows the Install button when the site cannot have plugins yet', async () => {
		mockRequests( {
			plugins: () => Promise.reject( { statusCode: 401, code: 'rest_cannot_view_plugins' } ),
		} );

		const { container } = renderCard();

		expect( await screen.findByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();
	} );

	// An install request would activate a plugin that the owner deactivated.
	it( 'shows a notice and no Install button when the plugins request fails', async () => {
		mockRequests( {
			plugins: () => Promise.reject( { statusCode: 500 } ),
		} );

		const { container } = renderCard();

		await waitFor( () =>
			expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
				'We could not load the plugins of your site. Reload the page to try again.'
			)
		);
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
		expect( requestSite ).not.toHaveBeenCalled();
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
		expect( requestSite ).not.toHaveBeenCalled();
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

	// The cached `completed` from the page load must not end the wait for the new transfer.
	it( 'keeps the spinner after a `transferring` response while the transfer runs', async () => {
		vi.useFakeTimers();
		transferStatus = 'completed';
		mockRequests( {
			install: transferringResponse( 'pending' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const { container } = renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);
		expect( container.querySelector( '.spinner' ) ).toBeVisible();

		transferStatus = 'active';
		await elapse( 10_000 );

		expect( container.querySelector( '.spinner' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Installed' ) ).not.toBeInTheDocument();
		expect( installRequests() ).toHaveLength( 1 );
		expect( requestSite ).not.toHaveBeenCalled();
	} );

	it( 'polls the plugins when the transfer completes, and shows "Installed"', async () => {
		vi.useFakeTimers();
		mockRequests( {
			install: transferringResponse( 'active' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const { container } = renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);
		await elapse( 1000 );
		expect( container.querySelector( '.spinner' ) ).toBeVisible();

		transferStatus = 'completed';
		sitePlugins = [ corePlugin( 'active' ) ];
		await elapse( 1000 );

		// The plugin is active on the Atomic site, but only the plugin poll reads it.
		expect( screen.queryByText( 'Installed' ) ).not.toBeInTheDocument();
		expect( requestSite ).toHaveBeenCalledTimes( 1 );
		expect( requestSite ).toHaveBeenCalledWith( SITE_ID );

		await elapse( POLL_INTERVAL_MS );

		// The poll can land at the last moment of `elapse()`, and React Query delivers its result
		// on a zero-delay timer, so wait for the render.
		expect( await screen.findByText( 'Installed' ) ).toBeVisible();
		expect( container.querySelector( '.spinner' ) ).not.toBeInTheDocument();
		await waitFor( () => expect( requestSite ).toHaveBeenCalledTimes( 2 ) );
	} );

	it( 'refreshes the site again when the plugin poll after a transfer times out', async () => {
		vi.useFakeTimers();
		mockRequests( {
			install: transferringResponse( 'active' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const { container } = renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);
		await elapse( 1000 );

		transferStatus = 'completed';
		await elapse( 1000 );
		expect( requestSite ).toHaveBeenCalledTimes( 1 );

		await elapse( POLL_TIMEOUT_MS );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
			'The installation is taking longer than expected. Check again in a few minutes.'
		);
		expect( requestSite ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'shows the transfer failure notice and the button when the transfer fails', async () => {
		vi.useFakeTimers();
		mockRequests( {
			install: transferringResponse( 'pending' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const { container } = renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);

		transferStatus = 'error';
		await elapse( 1000 );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
			'We could not prepare your site for this extension. Please try again.'
		);
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( requestSite ).not.toHaveBeenCalled();
	} );

	// A lagging database replica can answer with the site's previous transfer.
	it( 'ignores the status of an earlier transfer after a `transferring` response', async () => {
		vi.useFakeTimers();
		transferStatus = 'reverted';
		latestTransferId = 111;
		mockRequests( {
			install: transferringResponse( 'reverted' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const { container } = renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);
		await elapse( POLL_INTERVAL_MS );

		expect( container.querySelector( '.spinner' ) ).toBeVisible();
		expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();

		latestTransferId = TRANSFER_ID;
		transferStatus = 'error';
		await elapse( POLL_INTERVAL_MS );

		// The poll can land at the last moment of `elapse()`, so wait for the render.
		await waitFor( () =>
			expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
				'We could not prepare your site for this extension. Please try again.'
			)
		);
	} );

	// Both cards, and a reloaded page, have to show that a transfer runs, without a click.
	it( 'shows the spinner while a transfer runs on the site, then the button', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		mockRequests();

		const { container } = renderCard();
		await elapse( 1000 );

		expect( container.querySelector( '.spinner' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();

		transferStatus = 'completed';
		await elapse( 1000 );

		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( container.querySelector( '.spinner' ) ).not.toBeInTheDocument();
		expect( installRequests() ).toHaveLength( 0 );
		expect( requestSite ).not.toHaveBeenCalled();
	} );

	// The site can move to Atomic for one install at a time.
	it( 'disables the Install button of the other card while the transfer runs', async () => {
		vi.useFakeTimers();
		mockRequests( {
			install: transferringResponse( 'active' ),
		} );
		const otherAddOnMeta: PluginAddOnMeta = {
			...addOnMeta,
			addOnSlug: 'woocommerce-subscriptions-add-on',
			pluginSlug: 'woocommerce-subscriptions',
			name: 'WooCommerce Subscriptions',
		};

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		renderWithProvider(
			<>
				<div data-testid="clicked-card">
					<BundleAddOnCard addOnMeta={ addOnMeta } siteId={ SITE_ID } highlightFeatured />
				</div>
				<div data-testid="other-card">
					<BundleAddOnCard addOnMeta={ otherAddOnMeta } siteId={ SITE_ID } highlightFeatured />
				</div>
			</>
		);
		const clickedCard = screen.getByTestId( 'clicked-card' );
		const otherCard = screen.getByTestId( 'other-card' );
		await user.click( await within( clickedCard ).findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect(
				within( clickedCard ).queryByRole( 'button', { name: 'Install' } )
			).not.toBeInTheDocument()
		);
		await elapse( 1000 );

		expect( clickedCard.querySelector( '.spinner' ) ).toBeVisible();
		expect( within( otherCard ).getByRole( 'button', { name: 'Install' } ) ).toBeDisabled();
		expect( otherCard.querySelector( '.spinner' ) ).not.toBeInTheDocument();

		transferStatus = 'completed';
		await elapse( 1000 );

		// The clicked card ends its wait in the render after `elapse()`, and React Query tells the
		// other card on a zero-delay timer, so wait for the render.
		await waitFor( () =>
			expect( within( otherCard ).getByRole( 'button', { name: 'Install' } ) ).toBeEnabled()
		);
		expect( installRequests() ).toHaveLength( 1 );
	} );

	it( 'shows the transfer timeout notice when the transfer takes too long', async () => {
		vi.useFakeTimers();
		mockRequests( {
			install: transferringResponse( 'active' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const { container } = renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument()
		);

		await elapse( TRANSFER_TIMEOUT_MS );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
			'Your site is still being prepared. Check again in a few minutes.'
		);
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( requestSite ).not.toHaveBeenCalled();
	} );

	// The status query stops polling with its last `active` data, so only this card's own
	// timeout ends the spinner of a stuck transfer.
	it( 'shows the transfer timeout notice for a transfer seen at page load', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		mockRequests();

		const { container } = renderCard();
		await elapse( 1000 );
		expect( container.querySelector( '.spinner' ) ).toBeVisible();

		await elapse( TRANSFER_TIMEOUT_MS );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent(
			'Your site is still being prepared. Check again in a few minutes.'
		);
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( installRequests() ).toHaveLength( 0 );
		expect( requestSite ).not.toHaveBeenCalled();
	} );

	// The status query has stopped polling by then, and the same transfer does not restart it.
	it( 'sees the transfer complete after a retry that follows the transfer timeout', async () => {
		vi.useFakeTimers();
		mockRequests( {
			install: transferringResponse( 'active' ),
		} );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		renderCard();
		await user.click( await screen.findByRole( 'button', { name: 'Install' } ) );
		await elapse( TRANSFER_TIMEOUT_MS );

		await user.click( screen.getByRole( 'button', { name: 'Install' } ) );
		await waitFor( () => expect( installRequests() ).toHaveLength( 2 ) );
		await elapse( 1000 );
		expect( requestSite ).not.toHaveBeenCalled();

		transferStatus = 'completed';
		sitePlugins = [ corePlugin( 'active' ) ];
		await elapse( POLL_INTERVAL_MS );
		expect( requestSite ).toHaveBeenCalledWith( SITE_ID );

		await elapse( POLL_INTERVAL_MS );

		expect( await screen.findByText( 'Installed' ) ).toBeVisible();
	} );

	it( 'offers support at once for a transfer that is stuck at page load', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		isTransferStuck = true;
		mockRequests( {
			plugins: () => Promise.reject( { statusCode: 401, code: 'rest_cannot_view_plugins' } ),
		} );

		const { container } = renderCard();
		await elapse( 1000 );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent( STUCK_NOTICE );
		expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();
		expect( container.querySelector( '.spinner' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();

		await elapse( TRANSFER_TIMEOUT_MS );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent( STUCK_NOTICE );
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
	} );

	it( 'offers support when a transfer becomes stuck, then Install once it recovers', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		mockRequests();

		const { container } = renderCard();
		await elapse( 1000 );
		expect( container.querySelector( '.spinner' ) ).toBeVisible();

		isTransferStuck = true;
		await elapse( 1000 );

		expect( container.querySelector( '.components-notice' ) ).toHaveTextContent( STUCK_NOTICE );
		expect( container.querySelector( '.spinner' ) ).not.toBeInTheDocument();

		transferStatus = 'completed';
		isTransferStuck = false;
		await elapse( 1000 );

		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();
	} );

	it( 'shows "Installed" for an installed plugin while the transfer is stuck', async () => {
		transferStatus = 'relocating_switcheroo';
		isTransferStuck = true;
		sitePlugins = [ corePlugin( 'active' ) ];
		mockRequests();

		const { container } = renderCard();

		expect( await screen.findByText( 'Installed' ) ).toBeVisible();
		expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();
	} );

	// The endpoint counts from the creation of the transfer, so it reports every revert of an
	// older transfer as stuck.
	it( 'keeps the spinner while the site moves back from Atomic', async () => {
		vi.useFakeTimers();
		transferStatus = 'relocating_revert';
		isTransferStuck = true;
		mockRequests();

		const { container } = renderCard();
		await elapse( 1000 );

		expect( container.querySelector( '.spinner' ) ).toBeVisible();
		expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();
	} );

	it.each( [ 'pending', 'active', 'provisioned', 'relocating_switcheroo' ] )(
		'offers support for a stuck transfer in the `%s` status',
		async ( status ) => {
			transferStatus = status;
			isTransferStuck = true;
			mockRequests();

			renderCard();

			expect( await screen.findByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
		}
	);

	it( 'sees a transfer become stuck and recover on window focus after the polling stops', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		mockRequests();

		const { container } = renderCard();
		await elapse( TRANSFER_TIMEOUT_MS + 1000 );
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();

		isTransferStuck = true;
		await focusWindow();
		expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();

		transferStatus = 'completed';
		isTransferStuck = false;
		await focusWindow();
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();
	} );

	// The status query has stopped polling by then, so only the install response can tell the card.
	it.each( [
		[ 'reports it as stuck', () => mockStuckTransfer() ],
		[ 'does not report it as stuck', () => {} ],
		[ 'fails', () => ( wpcom.req.get as Mock ).mockRejectedValue( { statusCode: 500 } ) ],
	] )(
		'offers support after a stalled transfer error when the status refresh %s, until it recovers',
		async ( _, mockRefresh ) => {
			vi.useFakeTimers();
			transferStatus = 'active';
			mockRequests( {
				install: () => Promise.reject( stalledError ),
			} );

			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const queryClient = new QueryClient();
			const { container } = renderCard( queryClient );
			await elapse( TRANSFER_TIMEOUT_MS + 1000 );

			mockRefresh();
			const readsBefore = ( wpcom.req.get as Mock ).mock.calls.length;
			await user.click( screen.getByRole( 'button', { name: 'Install' } ) );
			await elapse( TRANSFER_TIMEOUT_MS );

			expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
			expect( container.querySelector( '.components-notice' ) ).toHaveTextContent( STUCK_NOTICE );
			expect( wpcom.req.get ).toHaveBeenCalledTimes( readsBefore + 1 );

			transferStatus = 'completed';
			isTransferStuck = false;
			mockTransferStatus();
			await focusWindow();

			expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
			expect( container.querySelector( '.components-notice' ) ).not.toBeInTheDocument();

			// A later transfer is a new one, so the old error must not come back with it.
			transferStatus = 'active';
			await act( () =>
				queryClient.invalidateQueries( { queryKey: getSiteTransferStatusQueryKey( SITE_ID ) } )
			);
			await elapse( 0 );
			expect( container.querySelector( '.spinner' ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Contact support' } ) ).not.toBeInTheDocument();
		}
	);

	it.each( [ 'is slow', 'fails' ] )(
		'keeps support for a finished status read before the stalled transfer error when the refresh %s',
		async ( refresh ) => {
			vi.useFakeTimers();
			transferStatus = 'active';
			let rejectInstall: ( error: unknown ) => void = () => {};
			mockRequests( {
				install: () => new Promise( ( _, reject ) => ( rejectInstall = reject ) ),
			} );

			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const queryClient = new QueryClient();
			renderCard( queryClient );
			await elapse( TRANSFER_TIMEOUT_MS + 1000 );
			await user.click( screen.getByRole( 'button', { name: 'Install' } ) );
			await elapse( 1000 );

			transferStatus = 'completed';
			await focusWindow();
			expect( queryClient.getQueryData( getSiteTransferStatusQueryKey( SITE_ID ) ) ).toMatchObject(
				{
					status: 'completed',
				}
			);

			let resolveRefresh: ( response: unknown ) => void = () => {};
			( wpcom.req.get as Mock ).mockImplementation( () =>
				refresh === 'fails'
					? Promise.reject( { statusCode: 500 } )
					: new Promise( ( resolve ) => ( resolveRefresh = resolve ) )
			);
			rejectInstall( stalledError );
			await elapse( 10_000 );

			expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();

			mockTransferStatus();
			resolveRefresh( { status: 'completed', atomic_transfer_id: TRANSFER_ID } );
			await elapse( 30_000 );

			expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
		}
	);

	// React Query joins a first read that is still in flight instead of starting a new one.
	it( 'ignores a first status read that started before the stalled transfer error', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		let resolveFirstRead: ( response: unknown ) => void = () => {};
		( wpcom.req.get as Mock ).mockImplementationOnce(
			() => new Promise( ( resolve ) => ( resolveFirstRead = resolve ) )
		);
		mockRequests( { install: () => Promise.reject( stalledError ) } );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		renderCard();
		await elapse( 1000 );
		await user.click( screen.getByRole( 'button', { name: 'Install' } ) );
		await elapse( 100 );
		resolveFirstRead( { status: 'completed', atomic_transfer_id: TRANSFER_ID } );
		await elapse( 1000 );

		expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Install' } ) ).not.toBeInTheDocument();
	} );

	// The error does not name its transfer, so the card cannot tell a new one from the stuck one.
	it( 'keeps support while a new transfer runs, until it ends', async () => {
		vi.useFakeTimers();
		transferStatus = 'active';
		mockRequests( { install: () => Promise.reject( stalledError ) } );

		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const queryClient = new QueryClient();
		renderCard( queryClient );
		await elapse( TRANSFER_TIMEOUT_MS + 1000 );
		await user.click( screen.getByRole( 'button', { name: 'Install' } ) );
		await elapse( 1000 );

		latestTransferId = TRANSFER_ID + 1;
		await focusWindow();
		expect( queryClient.getQueryData( getSiteTransferStatusQueryKey( SITE_ID ) ) ).toMatchObject( {
			atomic_transfer_id: TRANSFER_ID + 1,
		} );
		expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();

		transferStatus = 'completed';
		await focusWindow();
		expect( screen.getByRole( 'button', { name: 'Install' } ) ).toBeVisible();
	} );
} );
