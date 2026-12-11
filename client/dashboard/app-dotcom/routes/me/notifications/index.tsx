import { __ } from '@wordpress/i18n';
import { NotificationsCommentsSummary } from '../../../../account/comment-notifications/components/notifications-comments-summary';
import { NotificationsEmailsSummary } from '../../../../account/email-notifications/components/notifications-emails-summary';
import { NotificationsExtrasSummary } from '../../../../account/extra-notifications/components/notifications-extras-summary';
import { NotificationsSitesSummary } from '../../../../account/site-notifications/components/notifications-sites-summary';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { SummaryButtonList } from '../../../../components/summary-button-list';

function Notifications() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Notifications' ) }
					description={ __(
						'Control your notification preferences for site activity, comments, updates, and subscriptions.'
					) }
				/>
			}
		>
			<SummaryButtonList>
				<NotificationsSitesSummary />
				<NotificationsCommentsSummary />
				<NotificationsEmailsSummary />
				<NotificationsExtrasSummary />
			</SummaryButtonList>
		</PageLayout>
	);
}

export default Notifications;
