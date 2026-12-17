import config from '@automattic/calypso-config';
import { isWordPressComPage } from 'calypso/blocks/import/capture/url-validation-message-helper';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

/** Whether a source is imported (its pages, images and design) rather than migrated whole. */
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
 * Why a static source's import couldn't start, which the confirmation explains: the server won't take
 * it, didn't answer, or is already copying it to another site.
 */
export const STATIC_IMPORT_ISSUES = [ 'refused', 'unavailable', 'moving' ] as const;
export type StaticImportIssue = ( typeof STATIC_IMPORT_ISSUES )[ number ];
