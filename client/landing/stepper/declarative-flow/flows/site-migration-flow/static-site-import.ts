import config from '@automattic/calypso-config';
import {
	PLAN_PERSONAL,
	PLAN_PERSONAL_2_YEARS,
	PLAN_PERSONAL_3_YEARS,
	PLAN_PERSONAL_MONTHLY,
} from '@automattic/calypso-products';
import { isWordPressComPage } from 'calypso/blocks/import/capture/url-validation-message-helper';
import { addSchemeIfMissing } from 'calypso/lib/url';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

export const PERSONAL_PLAN_SLUGS = [
	PLAN_PERSONAL_MONTHLY,
	PLAN_PERSONAL,
	PLAN_PERSONAL_2_YEARS,
	PLAN_PERSONAL_3_YEARS,
];

export const canUseStaticSiteImport = (
	platform?: ImporterPlatform | null,
	from?: string | null
) =>
	config.isEnabled( 'migration/non-wordpress-source' ) &&
	!! platform &&
	platform !== 'wordpress' &&
	!! from &&
	! isWordPressComPage( from );

/** Whether the URL names a source for the static site import rather than a WordPress migration. */
export const isStaticSiteImportSource = ( query: URLSearchParams ) =>
	canUseStaticSiteImport(
		query.get( 'platform' ) as ImporterPlatform | null,
		query.get( 'from' )
	);

/** A source as the progress step names it, so the same site typed two ways still matches. */
export const normalizeSource = ( source = '' ) =>
	source.trim() ? addSchemeIfMissing( source.trim(), 'https' ).replace( /\/+$/, '' ) : '';

/**
 * Whether this run is a customer coming back from checkout without paying, for a new destination.
 * They get their site imported onto a free preview site, and pay to keep it.
 */
export const isCheckoutExitPreview = ( query: URLSearchParams ) =>
	query.get( 'checkoutExit' ) === '1' && ! query.get( 'siteId' ) && ! query.get( 'siteSlug' );
