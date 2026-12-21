import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { DevicesSettings } from '../../../../../account/comment-notifications/components/device-settings';
import { EmailSettings } from '../../../../../account/comment-notifications/components/email-settings';
import { WebSettings } from '../../../../../account/comment-notifications/components/web-settings';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function MeNotificationsCommentsScreen() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Comments' ) }
					description={ __(
						'Set your notification preferences for activity on comments you’ve made on other sites.'
					) }
				/>
			}
		>
			<Stack direction="column" gap="2xl">
				<WebSettings />
				<EmailSettings />
				<DevicesSettings />
			</Stack>
		</PageLayout>
	);
}
