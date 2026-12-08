import { __experimentalVStack as VStack } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { PauseAllEmails } from '../../../../../account/email-notifications/components/pause-all-emails';
import { SubscriptionSettings } from '../../../../../account/email-notifications/components/subscription-settings';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { wpcomLink } from '../../../../../utils/link';

export default function NotificationsEmails() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Emails' ) }
					description={ createInterpolateElement(
						__( 'To manage individual site subscriptions, <link>go to the Reader</link>.' ),
						{
							link: (
								<Link
									openInNewTab
									href={ wpcomLink( '/reader/subscriptions' ) }
									children={ null }
								/>
							),
						}
					) }
				/>
			}
		>
			<VStack spacing={ 4 }>
				<PauseAllEmails />
				<SubscriptionSettings />
			</VStack>
		</PageLayout>
	);
}
