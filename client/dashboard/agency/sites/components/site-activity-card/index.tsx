import { siteBySlugQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { agencySiteRoute } from '../../../../app-a4a/routes/sites/site/route';
import LatestActivityCard from '../../../../sites/activity/components/latest-activity-card';

export default function ActivityCard() {
	const { siteSlug } = agencySiteRoute.useParams();
	const { data: site } = useQuery( siteBySlugQuery( siteSlug ) );

	if ( ! site ) {
		return null;
	}

	return (
		<LatestActivityCard site={ site } activityLogUrl={ `/sites/${ siteSlug }/logs/activity` } />
	);
}
