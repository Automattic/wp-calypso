import config from '@automattic/calypso-config';
import { isWordPressComPage } from 'calypso/blocks/import/capture/url-validation-message-helper';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

/**
 * How the customer chose to move their site, whatever the lookup finds: migrated as WordPress, or
 * copied as a static site.
 */
export const MANUAL_PLATFORMS = [ 'wordpress', 'static' ] as const;
export type ManualPlatform = ( typeof MANUAL_PLATFORMS )[ number ];

/**
 * Whether a source is imported (its pages, images and design) rather than migrated whole. A
 * WordPress source only is when the customer chose that.
 */
export const canUseStaticSiteImport = (
	platform?: ImporterPlatform | null,
	from?: string | null,
	manualPlatform?: string | null
) =>
	config.isEnabled( 'migration/non-wordpress-source' ) &&
	!! platform &&
	( platform !== 'wordpress' || manualPlatform === 'static' ) &&
	!! from &&
	! isWordPressComPage( from );

/**
 * Why a static source's import couldn't start, which the confirmation explains: the server won't take
 * it, didn't answer, or is already copying it to another site.
 */
export const STATIC_IMPORT_ISSUES = [ 'refused', 'unavailable', 'moving' ] as const;
export type StaticImportIssue = ( typeof STATIC_IMPORT_ISSUES )[ number ];
