import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../app/analytics';
import { Notice, NoticeActionLink } from '../../../components/notice';

const FEEDBACK_URL = 'https://wp.me/p9zg7s-eO';

export default function NotificationsFeedbackNotice() {
	const { recordTracksEvent } = useAnalytics();

	return (
		<Notice
			title={ __( 'This page is a work in progress' ) }
			actions={
				<NoticeActionLink
					href={ FEEDBACK_URL }
					openInNewTab
					rel="noopener noreferrer"
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_notifications_inbox_feedback_click' )
					}
				>
					{ __( 'Leave feedback' ) }
				</NoticeActionLink>
			}
		>
			{ __( 'Some things are missing and others may change. Your feedback helps us shape it.' ) }
		</Notice>
	);
}
