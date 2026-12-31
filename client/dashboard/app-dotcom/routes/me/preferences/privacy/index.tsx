import config from '@automattic/calypso-config';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import DoNotSellCard from '../../../../../account/privacy/components/do-not-sell-card';
import DpaCard from '../../../../../account/privacy/components/dpa-card';
import { EmailTrackingCard } from '../../../../../account/privacy/components/email-tracking-card';
import ShareInviteCard from '../../../../../account/privacy/components/share-invite-card';
import UsageInformationCard from '../../../../../account/privacy/components/usage-information-card';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function PreferencesPrivacyScreen() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Privacy' ) }
					description={ __( 'Manage your privacy settings and data usage preferences.' ) }
				/>
			}
		>
			<Stack direction="column" gap="2xl">
				<UsageInformationCard />
				{ config.isEnabled( 'me/email-tracking-consent' ) && (
					<EmailTrackingCard source="privacy" />
				) }
				{ config.isEnabled( 'reader/share-invite' ) && <ShareInviteCard /> }
				<DpaCard />
				{ config.isEnabled( 'cookie-banner' ) && <DoNotSellCard /> }
			</Stack>
		</PageLayout>
	);
}
