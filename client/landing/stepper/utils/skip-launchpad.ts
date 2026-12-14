import { browserLocation } from '@automattic/calypso-url';
import { updateLaunchpadSettings } from '@automattic/launchpad';

type SkipLaunchpadProps = {
	siteId: string | number | null;
	siteSlug: string | null;
	redirectToHome?: boolean;
};

export const skipLaunchpad = async ( {
	siteId,
	siteSlug,
	redirectToHome = true,
}: SkipLaunchpadProps ) => {
	const siteIdOrSlug = siteId || siteSlug;
	if ( siteIdOrSlug ) {
		await updateLaunchpadSettings( siteIdOrSlug, { launchpad_screen: 'skipped' } );
	}

	if ( redirectToHome ) {
		return browserLocation.assign( `/home/${ siteIdOrSlug }` );
	}
};
