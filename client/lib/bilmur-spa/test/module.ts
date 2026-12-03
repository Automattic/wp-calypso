/**
 * @vitest-environment jsdom
 */

import { type Mock, vi } from 'vitest';
import type * as BilmurSpaModule from '../module';

const ONE_WEEK = 1000 * 60 * 60 * 24 * 7;

let mockFeatures: string[];
let mockBeaconOrigin: string;
let mockModuleUrl: string;

vi.mock( '@automattic/calypso-config', () => {
	const config = ( key: string ) => ( key === 'bilmur_spa_url' ? mockModuleUrl : mockBeaconOrigin );
	config.isEnabled = ( feature: string ) => mockFeatures.includes( feature );
	return { __esModule: true, default: config };
} );

describe( 'bilmur-spa module', () => {
	let lib: typeof BilmurSpaModule;
	let module: { init: Mock; setRouteRegion: Mock };
	let importModule: Mock;

	beforeEach( async () => {
		// The library keeps its state at the module level.
		vi.resetModules();
		lib = await import( '../module' );
		module = { init: vi.fn(), setRouteRegion: vi.fn() };
		importModule = vi.fn().mockResolvedValue( module );
		mockFeatures = [ 'bilmur-spa' ];
		mockBeaconOrigin = '';
		mockModuleUrl = 'https://example.com/bilmur-spa.min.js';
		document.head.innerHTML = '<meta id="bilmur" data-provider="wordpress.com" />';
	} );

	afterEach( () => {
		vi.useRealTimers();
		document.head.innerHTML = '';
	} );

	it( 'imports the module with manual and weekly cache busters and initializes it', async () => {
		vi.useFakeTimers().setSystemTime( 3 * ONE_WEEK + 1000 );

		await lib.loadBilmurSpa( importModule );

		expect( importModule ).toHaveBeenCalledWith(
			expect.stringMatching( /^https:\/\/example\.com\/bilmur-spa\.min\.js\?i=\d+&w=3$/ )
		);
		expect( module.init ).toHaveBeenCalledWith( { beaconOrigin: undefined } );
	} );

	it( 'imports the module from the origin of the page when its URL is relative', async () => {
		mockModuleUrl = '/wp-content/js/bilmur-spa.min.js';

		await lib.loadBilmurSpa( importModule );

		expect( importModule ).toHaveBeenCalledWith(
			expect.stringContaining( `${ window.location.origin }/wp-content/js/bilmur-spa.min.js?i=` )
		);
	} );

	it( 'imports nothing when the feature is disabled', async () => {
		mockFeatures = [];

		await lib.loadBilmurSpa( importModule );

		expect( importModule ).not.toHaveBeenCalled();
	} );

	it( 'imports nothing when the server left the configuration out of the document', async () => {
		document.head.innerHTML = '';

		await lib.loadBilmurSpa( importModule );

		expect( importModule ).not.toHaveBeenCalled();
	} );

	it( 'has the module report to the origin of the page when the beacon origin is /', async () => {
		mockBeaconOrigin = '/';

		await lib.loadBilmurSpa( importModule );

		expect( module.init ).toHaveBeenCalledWith( { beaconOrigin: window.location.origin } );
	} );

	it( 'passes on a route region that was set before the module loaded, and every one after', async () => {
		const [ before, after ] = [
			document.createElement( 'main' ),
			document.createElement( 'main' ),
		];

		lib.setRouteRegion( before );
		await lib.loadBilmurSpa( importModule );
		lib.setRouteRegion( after );

		expect( module.setRouteRegion.mock.calls ).toEqual( [ [ before ], [ after ] ] );
	} );

	it( 'leaves the app alone when the module fails to load', async () => {
		importModule.mockRejectedValue( new Error( 'blocked' ) );

		await expect( lib.loadBilmurSpa( importModule ) ).resolves.toBeUndefined();
		expect( () => lib.startNavigation( '/sites', '/sites', {} ) ).not.toThrow();
	} );
} );
