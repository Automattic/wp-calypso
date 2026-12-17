import config from '@automattic/calypso-config';

// Types for `bilmur-spa` (or rather, the used subset thereof).
// Since the module is loaded at runtime, we need to keep a local definition of the types here.
interface BilmurSpa {
	init( options: { beaconOrigin?: string } ): void;
	startNavigation( routeName: string, routePath: string, navigationKey: object ): void;
	completeNavigation( navigationKey: object ): void;
	// Not in every version of `bilmur-spa.min.js` that can get loaded.
	setRouteName?( routeName: string, navigationKey: object ): void;
	setRouteRegion( element: Element | null ): void;
}

type ImportModule = ( url: string ) => Promise< BilmurSpa >;

const ONE_WEEK = 1000 * 60 * 60 * 24 * 7;

// Manual cache-bust, to help with grabbing a new version before the weekly cycle.
// Just increment this counter whenever a new version is needed.
const MANUAL_COUNTER = 2;

let bilmur: BilmurSpa | undefined;

// The route region set through `setRouteRegion`.
// We store the value here, so that it can passed once the module has loaded.
let routeRegion: Element | null = null;

// Normalize module URL to work with `import()`.
function getModuleUrl() {
	const url = new URL( config< string >( 'bilmur_spa_url' ), document.baseURI );
	url.searchParams.set( 'i', String( MANUAL_COUNTER ) );
	url.searchParams.set( 'w', String( Math.floor( Date.now() / ONE_WEEK ) ) );
	return url.href;
}

// Where to send the reports in place of production, if anywhere.
// The config value is a URL relative to the page, so you can use `/` to send them
// to the origin, or `https://localhost:<port>/` to send to a different local server.
function getBeaconOrigin() {
	const beaconOrigin = config< string >( 'bilmur_spa_beacon_origin' );
	return beaconOrigin ? new URL( beaconOrigin, document.baseURI ).origin : undefined;
}

/**
 * Imports `bilmur-spa` and starts measuring.
 */
export function loadBilmurSpa(
	importModule: ImportModule = ( url ) => import( /* webpackIgnore: true */ /* @vite-ignore */ url )
) {
	if ( bilmur || ! config.isEnabled( 'bilmur-spa' ) || ! document.getElementById( 'bilmur' ) ) {
		return Promise.resolve();
	}

	return Promise.resolve()
		.then( () => importModule( getModuleUrl() ) )
		.then( ( module ) => {
			module.init( { beaconOrigin: getBeaconOrigin() } );
			if ( routeRegion ) {
				module.setRouteRegion( routeRegion );
			}
			bilmur = module;
		} )
		.catch( () => {} );
}

export function startNavigation( routeName: string, routePath: string, navigationKey: object ) {
	try {
		bilmur?.startNavigation( routeName, routePath, navigationKey );
	} catch {
		// Ignore errors, to avoid breaking the app if something fails.
	}
}

export function completeNavigation( navigationKey: object ) {
	try {
		bilmur?.completeNavigation( navigationKey );
	} catch {
		// Same as above.
	}
}

/**
 * Renames a navigation, useful where a better name is only available after the
 * navigation has started.
 * If it's not present on `bilmur-spa.min.js`, nothing happens, and the initial name
 * (provided on `startNavigation`) gets used.
 */
export function setRouteName( routeName: string, navigationKey: object ) {
	try {
		bilmur?.setRouteName?.( routeName, navigationKey );
	} catch {
		// Same as above.
	}
}

/**
 * Sets the route region (the element that routes get rendered into), for clients where that
 * element can get replaced while the app is running. It can be used as a callback ref.
 * Clients whose element stays in place can mark it with `data-bilmur-route-region` instead.
 */
export function setRouteRegion( element: Element | null ) {
	routeRegion = element;
	try {
		bilmur?.setRouteRegion( element );
	} catch {
		// Same as above.
	}
}
