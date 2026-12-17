import { localizeUrl } from '@automattic/i18n-utils';
import { __ } from '@wordpress/i18n';
import { Notice, NoticeActionLink } from '../../../components/notice';

export default function NotificationsFallbackNotice() {
	return (
		<Notice
			actions={
				<NoticeActionLink
					href={ localizeUrl( 'https://wordpress.com/support/third-party-cookies/' ) }
					openInNewTab
					rel="noopener noreferrer"
				>
					{ __( 'Learn about third-party cookies' ) }
				</NoticeActionLink>
			}
		>
			{ __(
				"Your notifications couldn't open on the page you were on, often because the browser blocks third-party cookies. You can read and reply to them here."
			) }
		</Notice>
	);
}
