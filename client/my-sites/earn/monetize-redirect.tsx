import { useEffect, useState, type ReactNode } from 'react';
import QuerySiteAdminMenu from 'calypso/components/data/query-site-admin-menu';
import { useSelector } from 'calypso/state';
import { getAdminMenu } from 'calypso/state/admin-menu/selectors';
import isJetpackModuleActive from 'calypso/state/selectors/is-jetpack-module-active';
import {
	getSiteAdminUrl,
	getSiteOption,
	getSiteSlug,
	isJetpackSite,
} from 'calypso/state/sites/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';

const MONETIZE_PAGE = 'admin.php?page=jetpack-monetize';

// How long to wait for a Simple site's admin menu before showing the Earn page.
const MENU_WAIT = 5000;

// The Monetize page's `?tab=` for each Earn section; any other section opens its Overview.
const TABS: Record< string, string > = {
	payments: 'payments',
	'paid-subscriptions': 'subscribers',
	supporters: 'subscribers',
	'ads-earnings': 'ads',
	'ads-payments': 'ads',
	'ads-settings': 'settings',
};

interface MenuItem {
	url?: string;
	children?: MenuItem[];
}

function isMonetizePageUrl( url: string ): boolean {
	try {
		const { pathname, searchParams } = new URL( url );
		return (
			pathname.endsWith( '/wp-admin/admin.php' ) &&
			searchParams.get( 'page' ) === 'jetpack-monetize'
		);
	} catch {
		return false;
	}
}

/**
 * The Monetize page's URL from a site's admin menu, which links it only where the page loads.
 */
export function findMonetizePageUrl( items: MenuItem[] ): string | null {
	for ( const item of items ) {
		if ( item.url && isMonetizePageUrl( item.url ) ) {
			return item.url;
		}
		const child = item.children && findMonetizePageUrl( item.children );
		if ( child ) {
			return child;
		}
	}
	return null;
}

/**
 * The Monetize tab that replaces an Earn section, carrying over the Earn URL's query args.
 */
export function getMonetizeTabUrl( pageUrl: string, section?: string, search = '' ): string {
	const url = new URL( pageUrl );
	const tab = section ? TABS[ section ] : undefined;
	// The page's router reads a tab from `p`.
	if ( tab ) {
		url.searchParams.set( 'p', '/?tab=' + tab );
	}
	// Monetize reads args like `stripe_connect_success` itself; `page` and `p` stay its own.
	new URLSearchParams( search ).forEach( ( value, key ) => {
		if ( key !== 'page' && key !== 'p' ) {
			url.searchParams.append( key, value );
		}
	} );
	return url.toString();
}

/**
 * Sends an Earn page to the site's Monetize page in wp-admin, or shows it where the site has none.
 */
export default function MonetizeRedirect( {
	section,
	fallback,
}: {
	section?: string;
	fallback: ReactNode;
} ) {
	const siteId = useSelector( getSelectedSiteId );
	const isJetpack = useSelector( ( state ) => isJetpackSite( state, siteId ) );
	const moduleActive = useSelector( ( state ) =>
		isJetpackModuleActive( state, siteId ?? 0, 'monetize', true )
	);
	const adminUrl = useSelector( ( state ) => getSiteAdminUrl( state, siteId, MONETIZE_PAGE ) );
	const menu = useSelector( ( state ) => getAdminMenu( state, siteId ) );
	const siteSlug = useSelector( ( state ) => getSiteSlug( state, siteId ) );
	const siteIntent = useSelector( ( state ) => getSiteOption( state, siteId, 'site_intent' ) );
	// The menu restored from browser storage can predate the flag changing, so wait for this visit's copy.
	const [ restoredMenu ] = useState( menu );
	const hasMenu = Array.isArray( menu ) && menu !== restoredMenu;

	// A failed menu request never settles, so stop waiting after a while.
	const [ menuTimedOut, setMenuTimedOut ] = useState( false );
	useEffect( () => {
		if ( isJetpack || hasMenu ) {
			return;
		}
		const timer = setTimeout( () => setMenuTimedOut( true ), MENU_WAIT );
		return () => clearTimeout( timer );
	}, [ isJetpack, hasMenu ] );

	// Jetpack sites, WoA included, load the page from the `monetize` module; Simple has no modules, so its menu says.
	let pageUrl: string | null | undefined;
	if ( isJetpack ) {
		pageUrl = moduleActive && adminUrl ? adminUrl : null;
	} else if ( hasMenu ) {
		pageUrl = findMonetizePageUrl( menu );
	} else {
		pageUrl = menuTimedOut ? null : undefined;
	}

	useEffect( () => {
		if ( ! pageUrl ) {
			return;
		}
		const { search, hash } = window.location;
		// A Stripe connection started from the launchpad goes back there, not via Monetize.
		if ( new URLSearchParams( search ).get( 'stripe_connect_success' ) === 'launchpad' ) {
			window.location.replace( `/setup/${ siteIntent }/launchpad?siteSlug=${ siteSlug }` );
			return;
		}
		window.location.replace( getMonetizeTabUrl( pageUrl, section, search ) + hash );
	}, [ pageUrl, section, siteIntent, siteSlug ] );

	if ( pageUrl === null ) {
		return <>{ fallback }</>;
	}

	return isJetpack ? null : <QuerySiteAdminMenu siteId={ siteId } />;
}
