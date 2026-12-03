import { useTranslate } from 'i18n-calypso';
import ReaderExportButton from 'calypso/blocks/reader-export-button';
import { READER_EXPORT_TYPE_SUBSCRIPTIONS } from 'calypso/blocks/reader-export-button/constants';
import ReaderImportButton from 'calypso/blocks/reader-import-button';
import { AddSitesButton } from 'calypso/landing/subscriptions/components/add-sites-button';
import ReaderSiteSubscriptions from './reader-site-subscriptions';
import SubscriptionsManagerWrapper from './subscriptions-manager-wrapper';
import useUnsubscribedNotice from './use-unsubscribed-notice';

const SiteSubscriptionsManager = () => {
	const translate = useTranslate();
	useUnsubscribedNotice();

	return (
		<>
			<div>
				<div>
					<SubscriptionsManagerWrapper
						actionButton={ <AddSitesButton /> }
						ellipsisMenuItems={
							<>
								<ReaderImportButton />
								<ReaderExportButton exportType={ READER_EXPORT_TYPE_SUBSCRIPTIONS } />
							</>
						}
						headerText={ translate( 'Manage subscribed sites' ) }
						subHeaderText={ translate( 'Manage your site, RSS, and newsletter subscriptions.' ) }
					>
						<ReaderSiteSubscriptions />
					</SubscriptionsManagerWrapper>
				</div>
			</div>
		</>
	);
};

export default SiteSubscriptionsManager;
