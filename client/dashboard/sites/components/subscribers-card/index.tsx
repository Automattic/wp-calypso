import { hasNewsletterSubscribersPage, newsletterAdminUrl } from '@automattic/newsletter-urls';
import { formatNumber } from '@automattic/number-formatters';
import { __ } from '@wordpress/i18n';
import { people } from '@wordpress/icons';
import OverviewCard from '../../../components/overview-card';
import { isSelfHostedJetpackConnected } from '../../../utils/site-types';
import type { Site } from '@automattic/api-core';

/**
 * Where to send someone to manage a site's subscribers.
 */
export function getSiteSubscribersUrl( site: Site ): string {
	const adminUrl = site.options?.admin_url;
	const usesNewsletterPage = hasNewsletterSubscribersPage( {
		isSelfHostedJetpack: !! isSelfHostedJetpackConnected( site ),
		jetpackVersion: site.options?.jetpack_version,
	} );

	if ( usesNewsletterPage && adminUrl ) {
		return newsletterAdminUrl( adminUrl, { tab: 'subscribers' } );
	}

	return `https://cloud.jetpack.com/subscribers/${ site.slug }`;
}

export default function SubscribersCard( { site }: { site: Site } ) {
	return (
		<OverviewCard
			icon={ people }
			title={ __( 'Subscribers' ) }
			heading={ formatNumber( site.subscribers_count ) }
			description={ __( 'Total subscribers.' ) }
			link={ getSiteSubscribersUrl( site ) }
			intent="success"
			tracksId="site-overview-subscribers"
		/>
	);
}
