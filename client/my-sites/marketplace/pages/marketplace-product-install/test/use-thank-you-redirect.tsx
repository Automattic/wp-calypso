/**
 * @vitest-environment jsdom
 */
import { waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { transferStates } from 'calypso/state/automated-transfer/constants';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import { useThankYouRedirect } from '../use-thank-you-redirect';

// Capture what the recovery hook is wired with.
let mockRecoveryProps:
	| {
			enabled: boolean;
			canActivate: boolean;
			ownsActivation: boolean;
			reinstallSlug: string | null;
	  }
	| undefined;
vi.mock( '../use-post-transfer-plugin-recovery', () => ( {
	usePostTransferPluginRecovery: ( props: typeof mockRecoveryProps ) => {
		mockRecoveryProps = props;
	},
} ) );

// Control the post-transfer site fetch.
let mockFreshSite: unknown;
const mockFetchFreshSite = vi.fn( () => Promise.resolve( mockFreshSite ) );
vi.mock( '@automattic/api-queries', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/api-queries' ) >(
		'@automattic/api-queries'
	) ),
	siteByIdQuery: () => ( {
		queryKey: [ 'tyr-site' ],
		queryFn: () => mockFetchFreshSite(),
	} ),
} ) );

const PLUGINS_URL =
	'https://example.wpcomstaging.com/wp-admin/plugins.php?activate=true&plugin_status=active';

const ATOMIC_READY = {
	ID: 1,
	is_wpcom_atomic: true,
	capabilities: { manage_options: true },
	options: { admin_url: 'https://example.wpcomstaging.com/wp-admin/' },
};

type Props = Parameters< typeof useThankYouRedirect >[ 0 ];
const baseProps: Props = {
	siteId: 1,
	selectedSiteSlug: 'example.wordpress.com',
	currentStep: 2,
	isPluginUploadFlow: false,
	pluginSlug: 'give',
	themeSlug: '',
	wpOrgTheme: null,
	isThemeActive: false,
	installedPlugin: { slug: 'give', id: 'give/give' },
	pluginActive: false,
	atomicFlow: true,
	automatedTransferStatus: transferStates.COMPLETE,
	durableTransferCompleted: false,
	isTransferredUpload: false,
	installAuthorized: true,
};
// A zip upload whose transfer is running: no product slug in the route, and no plugin in the store,
// since the list was last fetched while the site was still Simple.
const UPLOAD_PROPS: Partial< Props > = {
	isPluginUploadFlow: true,
	isTransferredUpload: true,
	pluginSlug: '',
	installedPlugin: null,
	pluginActive: false,
	atomicFlow: false,
	automatedTransferStatus: transferStates.ACTIVE,
};

const render = ( overrides?: Partial< Props > ) => {
	const { rerender, ...rest } = renderHookWithProvider(
		( props: Props ) => useThankYouRedirect( props ),
		{ initialProps: { ...baseProps, ...overrides } }
	);
	return {
		...rest,
		rerender: ( next: Partial< Props > ) => rerender( { ...baseProps, ...overrides, ...next } ),
	};
};

describe( 'useThankYouRedirect', () => {
	// jsdom can't navigate, so stand in a plain location object and read back the href the hook sets.
	let originalLocation: Location;

	beforeEach( () => {
		vi.clearAllMocks();
		mockRecoveryProps = undefined;
		mockFreshSite = null;
		originalLocation = window.location;
		Object.defineProperty( window, 'location', {
			configurable: true,
			writable: true,
			value: { ...originalLocation, href: '' },
		} );
	} );

	afterEach( () => {
		Object.defineProperty( window, 'location', {
			configurable: true,
			writable: true,
			value: originalLocation,
		} );
	} );

	it( 'owns activation only in the two recovery windows', () => {
		// Checkout-initiated flow observes a background transfer from step 0.
		render( { atomicFlow: false, currentStep: 0 } );
		expect( mockRecoveryProps?.ownsActivation ).toBe( true );
		render( { atomicFlow: false, currentStep: 2 } );
		expect( mockRecoveryProps?.ownsActivation ).toBe( false );

		// Component-driven transfer lands the plugin at step 2.
		render( { atomicFlow: true, currentStep: 0 } );
		expect( mockRecoveryProps?.ownsActivation ).toBe( false );
		render( { atomicFlow: true, currentStep: 1 } );
		expect( mockRecoveryProps?.ownsActivation ).toBe( false );
		render( { atomicFlow: true, currentStep: 2 } );
		expect( mockRecoveryProps?.ownsActivation ).toBe( true );
	} );

	it( 'enables recovery for the component-driven atomic-transfer flow once the site is Atomic', async () => {
		mockFreshSite = ATOMIC_READY;
		render( { atomicFlow: true, pluginActive: false } );
		await waitFor( () => expect( mockRecoveryProps?.enabled ).toBe( true ) );
	} );

	it( 'enables recovery for the checkout-initiated activation window', async () => {
		mockFreshSite = ATOMIC_READY;
		render( { atomicFlow: false, currentStep: 0, pluginActive: false } );

		await waitFor( () => expect( mockRecoveryProps?.enabled ).toBe( true ) );
		expect( mockRecoveryProps?.ownsActivation ).toBe( true );
	} );

	it.each( [
		[ 'is absent', { installedPlugin: null, reinstallSlug: 'give' } ],
		[ 'is inactive', {} ],
	] )(
		'does not install or activate a plugin that %s on a visit without authorization',
		async ( _case: string, overrides: Partial< Props > ) => {
			mockFreshSite = ATOMIC_READY;
			render( {
				...overrides,
				atomicFlow: false,
				currentStep: 0,
				pluginActive: false,
				installAuthorized: false,
			} );
			await waitFor( () => expect( mockRecoveryProps?.canActivate ).toBe( true ) );

			expect( mockRecoveryProps?.enabled ).toBe( false );
			expect( mockRecoveryProps?.reinstallSlug ).toBeNull();
		}
	);

	it( 'enables recovery from a durable completion when the legacy status was lost', async () => {
		mockFreshSite = ATOMIC_READY;
		render( {
			atomicFlow: true,
			automatedTransferStatus: null,
			durableTransferCompleted: true,
		} );

		await waitFor( () => expect( mockRecoveryProps?.canActivate ).toBe( true ) );
		expect( mockFetchFreshSite ).toHaveBeenCalled();
	} );

	it( 'keeps the fresh-site query gated without either completion signal', () => {
		mockFreshSite = ATOMIC_READY;
		render( {
			atomicFlow: true,
			automatedTransferStatus: null,
			durableTransferCompleted: false,
		} );

		expect( mockFetchFreshSite ).not.toHaveBeenCalled();
		expect( mockRecoveryProps?.canActivate ).toBe( false );
	} );

	it( 'does not redirect after an atomic transfer while the plugin is still inactive', async () => {
		mockFreshSite = ATOMIC_READY;
		render( { atomicFlow: true, pluginActive: false } );
		// Wait for the fresh site to resolve (readiness satisfied), so a premature redirect would fire.
		await waitFor( () => expect( mockRecoveryProps?.canActivate ).toBe( true ) );
		expect( window.location.href ).toBe( '' );
	} );

	it( 'looks for an uploaded plugin, and owns activating it, once its transfer completes', async () => {
		// It arrives with the transfer, so nothing else is watching for it or can retry activating it.
		mockFreshSite = ATOMIC_READY;
		const { rerender } = render( UPLOAD_PROPS );
		await waitFor( () => expect( mockRecoveryProps?.canActivate ).toBe( true ) );
		expect( mockRecoveryProps?.enabled ).toBe( false );

		rerender( { automatedTransferStatus: transferStates.COMPLETE } );
		await waitFor( () => expect( mockRecoveryProps?.enabled ).toBe( true ) );
		expect( mockRecoveryProps?.ownsActivation ).toBe( true );
	} );

	it( 'redirects an uploaded zip once its plugin reads active', async () => {
		mockFreshSite = ATOMIC_READY;
		const { rerender } = render( UPLOAD_PROPS );
		await waitFor( () => expect( mockRecoveryProps?.canActivate ).toBe( true ) );

		// The polled plugin list turns up the uploaded plugin, active.
		rerender( {
			automatedTransferStatus: transferStates.COMPLETE,
			installedPlugin: { slug: 'uploaded', id: 'uploaded/uploaded' },
			pluginActive: true,
		} );
		await waitFor( () => expect( window.location.href ).toBe( PLUGINS_URL ) );
	} );

	it( 'does not look for a plugin on an upload that never transferred', async () => {
		// A direct upload to an Atomic site installs in place; its own flow activates and redirects.
		mockFreshSite = ATOMIC_READY;
		render( {
			...UPLOAD_PROPS,
			isTransferredUpload: false,
			automatedTransferStatus: transferStates.COMPLETE,
		} );
		await waitFor( () => expect( mockRecoveryProps?.canActivate ).toBe( true ) );

		expect( mockRecoveryProps?.enabled ).toBe( false );
	} );

	it( 'redirects once the plugin is active', async () => {
		mockFreshSite = ATOMIC_READY;
		render( { atomicFlow: true, pluginActive: true } );
		await waitFor( () => expect( window.location.href ).toBe( PLUGINS_URL ) );
	} );

	it( 'hands the recovery the slug to reinstall should the transfer drop the plugin', async () => {
		mockFreshSite = ATOMIC_READY;
		render( { atomicFlow: true, pluginActive: false, reinstallSlug: 'give' } );
		await waitFor( () => expect( mockRecoveryProps?.enabled ).toBe( true ) );
		expect( mockRecoveryProps?.reinstallSlug ).toBe( 'give' );
	} );
} );
