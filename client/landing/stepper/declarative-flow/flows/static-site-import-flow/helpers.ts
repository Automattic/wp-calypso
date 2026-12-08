import config from '@automattic/calypso-config';
import { isWordPressComPage } from 'calypso/blocks/import/capture/url-validation-message-helper';
import { addSchemeIfMissing } from 'calypso/lib/url';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

export const canUseStaticSiteImport = (
	platform?: ImporterPlatform | null,
	from?: string | null
) =>
	config.isEnabled( 'migration/non-wordpress-source' ) &&
	!! platform &&
	platform !== 'wordpress' &&
	!! from &&
	! isWordPressComPage( from );

/**
 * Whether this run is a customer coming back from checkout without paying, for a new destination.
 * They get their site imported onto a free preview site, and pay to keep it.
 */
export const isCheckoutExitPreview = ( query: URLSearchParams ) =>
	query.get( 'checkoutExit' ) === '1' && ! query.get( 'siteId' ) && ! query.get( 'siteSlug' );

const CONFIRMED_IMPORT_KEY = 'static-site-import-confirmed';

type ImportTarget = { from: string; siteId?: number | string | null; siteSlug?: string | null };

const normalizeSource = ( source: string ) =>
	addSchemeIfMissing( source.trim(), 'https' ).replace( /\/+$/, '' );

/**
 * Records, for this tab, that the customer confirmed importing this source over this destination.
 * A query param can't do this: anyone can put one in a link.
 */
export const markImportConfirmed = ( { from, siteId, siteSlug }: ImportTarget ) => {
	try {
		window.sessionStorage.setItem(
			CONFIRMED_IMPORT_KEY,
			JSON.stringify( {
				from: normalizeSource( from ),
				siteId: siteId ? String( siteId ) : '',
				siteSlug: siteSlug ?? '',
			} )
		);
	} catch {}
};

/**
 * Whether this tab confirmed importing the URL's source over the URL's destination.
 */
export const isImportConfirmed = ( query: URLSearchParams ) => {
	let confirmed: { from?: string; siteId?: string; siteSlug?: string } | null;
	try {
		confirmed = JSON.parse( window.sessionStorage.getItem( CONFIRMED_IMPORT_KEY ) ?? 'null' );
	} catch {
		return false;
	}
	const from = query.get( 'from' );
	const siteId = query.get( 'siteId' );
	const siteSlug = query.get( 'siteSlug' );
	return (
		!! confirmed?.from &&
		!! from &&
		confirmed.from === normalizeSource( from ) &&
		( siteId ? confirmed.siteId === siteId : confirmed.siteSlug === siteSlug )
	);
};

export const clearImportConfirmed = () => {
	try {
		window.sessionStorage.removeItem( CONFIRMED_IMPORT_KEY );
	} catch {}
};
