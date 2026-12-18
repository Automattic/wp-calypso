import { siteByIdQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'calypso/state';
import { getCurrentUserEmail } from 'calypso/state/current-user/selectors';
import { SiteLive } from './site-live';
import type { Site } from '@automattic/api-core';

const isLaunched = ( site: Site | undefined ) =>
	site?.launch_status === 'launched' && ! site.is_coming_soon;

/**
 * The end of a real claim, on the thank-you page. WordPress.com launches the site
 * in the background after the payment, so this waits for it.
 */
export function ClaimedSiteLive( {
	siteId,
	planName,
	domain,
}: {
	siteId: number;
	planName?: string;
	/** A domain bought along with the plan. */
	domain?: string;
} ) {
	const email = useSelector( getCurrentUserEmail );
	const { data: site } = useQuery( {
		...siteByIdQuery( siteId ),
		refetchInterval: ( { state } ) => ( isLaunched( state.data ) ? false : 3000 ),
	} );
	const address = site ? new URL( site.URL ).host : '';

	return (
		<SiteLive
			title={ site?.name || address }
			address={ address }
			url={ site?.URL }
			isLive={ isLaunched( site ) }
			comingDomain={ site && domain !== address ? domain : undefined }
			manageUrl={ site && `/home/${ site.slug }` }
			planName={ planName }
			email={ email ?? undefined }
		/>
	);
}
