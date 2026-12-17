import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useSiteTimezone } from '../../../../../sites/hooks/use-site-timezone';
import { ScanContent } from '../../../../../sites/scan/components/scan-content';
import { agencySiteRoute } from '../route';

export default function AgencySiteScanScreen( { scanTab }: { scanTab: 'active' | 'history' } ) {
	const { siteSlug } = agencySiteRoute.useParams();
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { gmtOffset, timezoneString } = useSiteTimezone( site.ID );

	return (
		<ScanContent
			site={ site }
			scanTab={ scanTab }
			timezoneString={ timezoneString }
			gmtOffset={ gmtOffset }
		/>
	);
}
