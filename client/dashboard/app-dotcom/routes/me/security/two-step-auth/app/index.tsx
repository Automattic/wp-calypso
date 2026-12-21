import { userSettingsQuery } from '@automattic/api-queries';
import { localizeUrl } from '@automattic/i18n-utils';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import PrintBackupCodes from '../../../../../../account/two-step-auth/components/print-backup-codes';
import ScanQRCode from '../../../../../../account/two-step-auth/components/scan-qr-code';
import SecurityTwoStepAuthPageLayout from '../../../../../../account/two-step-auth/components/two-step-auth-page-layout';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import { Notice } from '../../../../../../components/notice';

export default function SecurityTwoStepAuthAppScreen() {
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );

	const isTwoStepAppEnabled = userSettings.two_step_app_enabled;
	const [ wasTwoStepAppEnabledOnLoad ] = useState( isTwoStepAppEnabled );
	const isBackupCodesPrinted = userSettings.two_step_backup_codes_printed;
	const username = userSettings.user_login;

	const showPrintBackupCodes = isTwoStepAppEnabled && ! isBackupCodesPrinted;

	return (
		<SecurityTwoStepAuthPageLayout>
			<Stack direction="column" gap="2xl">
				{ ! isTwoStepAppEnabled && (
					<Notice variant="info" title={ __( 'Before you continue' ) }>
						{ createInterpolateElement(
							__(
								'You‘ll need an authenticator app like Google Authenticator or Authy installed on your device to enable two-step authentication. <learnMoreLink />'
							),
							{
								learnMoreLink: (
									<InlineSupportLink
										supportPostId={ 58847 }
										supportLink={ localizeUrl(
											'https://wordpress.com/support/security/two-step-authentication/#use-an-app'
										) }
									/>
								),
							}
						) }
					</Notice>
				) }

				{ showPrintBackupCodes ? (
					<PrintBackupCodes
						username={ username }
						generateOnMount={ ! wasTwoStepAppEnabledOnLoad }
					/>
				) : (
					<ScanQRCode />
				) }
			</Stack>
		</SecurityTwoStepAuthPageLayout>
	);
}
