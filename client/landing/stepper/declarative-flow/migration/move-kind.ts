import { canUseStaticSiteImport } from './static-import';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

/**
 * How a source moves: a WordPress site is migrated whole, a static one is rebuilt from its address,
 * and an import only adds a platform's content. A `wpcom` source is already here, however the
 * customer chose to move it.
 */
export type MoveKind = 'wordpress' | 'static' | 'import' | 'wpcom';

/**
 * Reads the kind of move from the flow's query params. None until the source has been looked up.
 */
export const getMoveKind = ( query: URLSearchParams ): MoveKind | undefined => {
	const from = query.get( 'from' );
	const platform = query.get( 'platform' ) as ImporterPlatform | null;
	const isWordPress = platform === 'wordpress';

	if ( isWordPress && from && query.get( 'isWpcom' ) === 'true' ) {
		return 'wpcom';
	}
	if (
		platform &&
		platform !== 'unknown' &&
		( query.get( 'action' ) === 'import' || ( ! from && ! isWordPress ) )
	) {
		return 'import';
	}
	if ( canUseStaticSiteImport( platform, from, query.get( 'manualPlatform' ) ) ) {
		return 'static';
	}
	return isWordPress && from ? 'wordpress' : undefined;
};
