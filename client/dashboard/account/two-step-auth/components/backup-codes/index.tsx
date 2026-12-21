import { userSettingsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Badge, Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { securityTwoStepAuthBackupCodesRoute } from '../../../../app-dotcom/routes/me/security/two-step-auth/backup-codes/route';
import { ActionList } from '../../../../components/action-list';
import { Card, CardBody } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import VerifyCodeForm from '../verify-code-form';

export default function BackupCodes() {
	const router = useRouter();
	const { recordTracksEvent } = useAnalytics();
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const isBackupCodesPrinted = userSettings.two_step_backup_codes_printed;

	const { createErrorNotice, createSuccessNotice } = useDispatch( noticesStore );

	const title = __( 'Backup codes' );
	const description = __(
		'Backup codes let you access your account if you lose your phone or can’t use your authenticator app. Each code can only be used once.'
	);
	const generateButton = (
		<Button
			variant="secondary"
			size="compact"
			onClick={ () => {
				recordTracksEvent(
					'calypso_dashboard_security_two_step_auth_actions_generate_backup_codes_click'
				);
				router.navigate( { to: securityTwoStepAuthBackupCodesRoute.fullPath } );
			} }
		>
			{ __( 'Generate new codes' ) }
		</Button>
	);

	return (
		<>
			{ isBackupCodesPrinted ? (
				<ActionList>
					<ActionList.ActionItem
						title={
							<Stack gap="sm" align="center" justify="flex-start" wrap="wrap" render={ <span /> }>
								<span>{ title }</span>
								<Badge intent="stable">{ __( 'Verified' ) }</Badge>
							</Stack>
						}
						description={ description }
						actions={ generateButton }
					/>
				</ActionList>
			) : (
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg">
							<Stack gap="xl" align="flex-start" justify="space-between">
								<SectionHeader level={ 3 } title={ title } description={ description } />
								<Stack direction="column" gap="sm" style={ { flexShrink: 0 } }>
									{ generateButton }
								</Stack>
							</Stack>
							<VerifyCodeForm
								showCancelButton={ false }
								primaryButtonText={ __( 'Verify' ) }
								customField={ {
									label: __( 'Type a backup code to verify' ),
									placeholder: '12345678',
								} }
								actionType="create-backup-receipt"
								onSuccess={ () => {
									createSuccessNotice( __( 'Backup codes verified.' ), {
										type: 'snackbar',
									} );
								} }
								onError={ () => {
									createErrorNotice( __( 'Failed to verify backup codes.' ), {
										type: 'snackbar',
									} );
								} }
								infoNoticeText={ __(
									'New backup codes have been generated, but need to be verified.'
								) }
							/>
						</Stack>
					</CardBody>
				</Card>
			) }
		</>
	);
}
