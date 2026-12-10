import { isEnabled } from '@automattic/calypso-config';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Suspense } from 'react';
import { BrowserNotificationCard } from '../../../../../account/site-notifications/components/browser-notification-card';
import { BrowserNotificationNotice } from '../../../../../account/site-notifications/components/browser-notification-notice';
import { Loading } from '../../../../../account/site-notifications/components/notifications-sites-loading';
import { PausedNotificationNotice } from '../../../../../account/site-notifications/components/paused-notification-notice';
import { SiteListSettings } from '../../../../../account/site-notifications/components/site-list-settings';
import { SubscriberNotificationCard } from '../../../../../account/site-notifications/components/subscriber-notification-card';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function NotificationsSites() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Sites' ) }
					description={ __(
						'Set your notification preferences for different site activities, such as new comments, mentions or followers. Choose to be notified by email, in-product, or both.'
					) }
				/>
			}
		>
			<BrowserNotificationNotice />
			<PausedNotificationNotice />

			<VStack spacing={ 8 }>
				<BrowserNotificationCard />
				{ isEnabled( 'notifications/subscriber-alerts' ) && <SubscriberNotificationCard /> }
				<Suspense fallback={ <Loading /> }>
					<SiteListSettings />
				</Suspense>
			</VStack>
		</PageLayout>
	);
}
