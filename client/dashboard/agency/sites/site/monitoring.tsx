import { agencySiteRoute } from '../../../app/router/agency';
import SiteMonitoring from '../../../app-dotcom/routes/sites/site/monitoring';

export default function AgencySiteMonitoring() {
	const { siteSlug } = agencySiteRoute.useParams();
	return <SiteMonitoring siteSlug={ siteSlug } />;
}
