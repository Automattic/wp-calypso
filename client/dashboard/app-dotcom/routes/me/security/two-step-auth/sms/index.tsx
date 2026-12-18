import { userSettingsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import PrintBackupCodes from '../../../../../../account/two-step-auth/components/print-backup-codes';
import SetupPhoneNumber from '../../../../../../account/two-step-auth/components/setup-phone-number';
import SecurityTwoStepAuthPageLayout from '../../../../../../account/two-step-auth/components/two-step-auth-page-layout';

export default function SecurityTwoStepAuthSmsScreen() {
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );

	const isTwoStepSMSEnabled = userSettings.two_step_sms_enabled;
	const [ wasTwoStepSMSEnabledOnLoad ] = useState( isTwoStepSMSEnabled );
	const isBackupCodesPrinted = userSettings.two_step_backup_codes_printed;
	const showPrintBackupCodes = isTwoStepSMSEnabled && ! isBackupCodesPrinted;

	const username = userSettings.user_login;

	return (
		<SecurityTwoStepAuthPageLayout>
			{ showPrintBackupCodes ? (
				<PrintBackupCodes username={ username } generateOnMount={ ! wasTwoStepSMSEnabledOnLoad } />
			) : (
				<SetupPhoneNumber userSettings={ userSettings } />
			) }
		</SecurityTwoStepAuthPageLayout>
	);
}
