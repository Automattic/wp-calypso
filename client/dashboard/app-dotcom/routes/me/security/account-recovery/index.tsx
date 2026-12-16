import { __ } from '@wordpress/i18n';
import RecoveryEmail from '../../../../../account/account-recovery/components/recovery-email';
import RecoverySMS from '../../../../../account/account-recovery/components/recovery-sms';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function SecurityAccountRecoveryScreen() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Account recovery' ) }
					description={ __(
						'If you ever have problems accessing your account, WordPress.com will use what you enter here to verify your identity.'
					) }
				/>
			}
		>
			<RecoveryEmail />
			<RecoverySMS />
		</PageLayout>
	);
}
