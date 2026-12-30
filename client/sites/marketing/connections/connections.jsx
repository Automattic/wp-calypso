import { localize } from 'i18n-calypso';
import QueryKeyringConnections from 'calypso/components/data/query-keyring-connections';
import QueryKeyringServices from 'calypso/components/data/query-keyring-services';
import QueryP2Connections from 'calypso/components/data/query-p2-connections';
import QuerySiteKeyrings from 'calypso/components/data/query-site-keyrings';
import { useRequestSiteChecklistTaskUpdate } from 'calypso/data/site-checklist';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import GoogleAnalyticsSettings from 'calypso/my-sites/site-settings/analytics/form-google-analytics';
import { useSelector } from 'calypso/state';
import { CHECKLIST_KNOWN_TASKS } from 'calypso/state/data-layer/wpcom/checklist/index.js';
import { isAdminInterfaceWPAdmin } from 'calypso/state/sites/selectors';
import SharingServicesGroup from './services-group';
import SocialPlaceholder from './social-placeholder';

const SharingConnections = ( { translate, isP2Hub, siteId } ) => {
	useRequestSiteChecklistTaskUpdate( siteId, CHECKLIST_KNOWN_TASKS.POST_SHARING_ENABLED );

	const adminInterfaceIsWPAdmin = useSelector( ( state ) =>
		isAdminInterfaceWPAdmin( state, siteId )
	);

	return (
		<>
			<PageViewTracker path="/marketing/connections/:site" title="Marketing > Connections" />

			{ isP2Hub && <QueryP2Connections siteId={ siteId } /> }
			{ ! isP2Hub && <QueryKeyringConnections /> }
			{ ! isP2Hub && <QuerySiteKeyrings siteId={ siteId } /> }
			{ ! isP2Hub && <SocialPlaceholder siteId={ siteId } /> }

			<QueryKeyringServices />
			<SharingServicesGroup
				type="other"
				title={ translate( 'Manage connections' ) }
				numberOfPlaceholders={ isP2Hub ? 2 : undefined }
			/>

			{ adminInterfaceIsWPAdmin && <GoogleAnalyticsSettings /> }
		</>
	);
};

export default localize( SharingConnections );
