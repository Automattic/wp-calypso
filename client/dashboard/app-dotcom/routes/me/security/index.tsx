import { isAutomatticianQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import SecurityAccountRecoverySummary from '../../../../account/account-recovery/components/account-recovery-summary';
import RecoveryNudgeNotice from '../../../../account/account-recovery/components/recovery-nudge-notice';
import SecurityConnectedAppsSummary from '../../../../account/connected-apps/components/connected-apps-summary';
import SecurityLegacyContactSummary from '../../../../account/legacy-contact/components/legacy-contact-summary';
import SecurityPasswordSummary from '../../../../account/password/components/password-summary';
import SecuritySessionsSummary from '../../../../account/sessions/components/sessions-summary';
import SecuritySocialLoginsSummary from '../../../../account/social-logins/components/social-logins-summary';
import SecuritySshKeySummary from '../../../../account/ssh-keys/components/ssh-keys-summary';
import SecurityTwoStepAuthSummary from '../../../../account/two-step-auth/components/two-step-auth-summary';
import { useAppContext } from '../../../../app/context';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { isSessionsEnabled } from './sessions/route';

export default function SecurityScreen() {
	const { supports } = useAppContext();
	const enabled = isSessionsEnabled();
	const { data: isAutomattician } = useQuery( { ...isAutomatticianQuery(), enabled } );

	if ( ! supports.me ) {
		return null;
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Security' ) }
					description={ __( 'Manage your account security settings and authentication methods.' ) }
				/>
			}
			notices={ <RecoveryNudgeNotice /> }
		>
			<SummaryButtonList>
				<SecurityPasswordSummary />
				<SecurityAccountRecoverySummary />
				<SecurityTwoStepAuthSummary />
				{ enabled && isAutomattician ? <SecuritySessionsSummary /> : null }
				<SecuritySshKeySummary />
				<SecurityConnectedAppsSummary />
				<SecuritySocialLoginsSummary />
				<SecurityLegacyContactSummary />
			</SummaryButtonList>
			<PerformanceTrackerStop />
		</PageLayout>
	);
}
