import { agencySiteRoute } from '../../../app/router/agency';
import SitePerformance from '../../../app-dotcom/routes/sites/site/performance/layout';

export default function AgencySitePerformance() {
	const { siteSlug } = agencySiteRoute.useParams();
	return <SitePerformance siteSlug={ siteSlug } />;
}
