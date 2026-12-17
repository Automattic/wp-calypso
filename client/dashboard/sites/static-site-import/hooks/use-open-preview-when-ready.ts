import { browserLocation } from '@automattic/calypso-url';
import { useEffect, useState } from 'react';
import type { StaticSiteImport } from '@automattic/api-queries';

/**
 * Open a preview site once its move finishes while the customer watches it here. Only after the
 * move was seen in progress, so coming back to a finished preview's Overview stays on it.
 * @param siteImport The site's import, from useStaticSiteImport().
 * @returns Whether the preview is about to open, so the progress can stay up until it does
 *          rather than the Overview showing for a moment first.
 */
export function useOpenPreviewWhenReady( siteImport: StaticSiteImport | null ) {
	const [ hasSeenMoving, setHasSeenMoving ] = useState( false );
	const status = siteImport?.status;
	const previewUrl = siteImport?.previewUrl;
	if ( status === 'moving' && siteImport?.session && ! hasSeenMoving ) {
		setHasSeenMoving( true );
	}
	const isFinishedHere = hasSeenMoving && status === 'finished';
	const willOpen = isFinishedHere && ( Boolean( previewUrl ) || !! siteImport?.isLookingUpPreview );
	useEffect( () => {
		if ( isFinishedHere && previewUrl ) {
			browserLocation.assign( previewUrl );
		}
	}, [ isFinishedHere, previewUrl ] );
	return willOpen;
}
