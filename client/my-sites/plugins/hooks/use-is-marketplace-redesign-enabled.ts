import { isEnabled } from '@automattic/calypso-config';
import { useSelector } from 'react-redux';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';

/**
 * Hook to determine if the marketplace redesign feature should be applied: the
 * 'marketplace-redesign' feature flag is enabled and no site is selected.
 * @returns {boolean} Whether the marketplace redesign should be applied.
 */
export function useIsMarketplaceRedesignEnabled(): boolean {
	const siteId = useSelector( getSelectedSiteId );

	// Never show redesign when a site is selected
	if ( siteId ) {
		return false;
	}

	return isEnabled( 'marketplace-redesign' );
}
