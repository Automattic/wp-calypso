import { type UserSettings } from '@automattic/api-core';
import { userSettingsMutation, userSettingsQuery } from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { CheckboxControl, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState, useEffect, useCallback } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../components/card';
import { ConfirmationModal } from '../pause-all-emails-confirmation-modal';

const isAllWpcomEmailsDisabled = ( settings: UserSettings ) => {
	return settings.subscription_delivery_email_blocked === true;
};

export const PauseAllEmails = () => {
	const { data: settings } = useSuspenseQuery( userSettingsQuery() );
	const { recordTracksEvent } = useAnalytics();
	const [ enabled, setEnabled ] = useState( isAllWpcomEmailsDisabled( settings ) );

	const {
		mutate: updateSettings,
		isPending: isSaving,
		isSuccess: isSettingsUpdated,
	} = useMutation(
		withSnackbar( userSettingsMutation(), {
			success: enabled ? __( 'All emails paused.' ) : __( 'All emails unpaused.' ),
			error: __( 'Failed to pause all emails.' ),
		} )
	);

	const originalState = isAllWpcomEmailsDisabled( settings );
	const [ isConfirmDialogOpen, setIsConfirmDialogOpen ] = useState( false );

	useEffect( () => {
		if ( isSettingsUpdated ) {
			setIsConfirmDialogOpen( false );
			recordTracksEvent( 'calypso_dashboard_notifications_pause_all_emails', {
				all_emails_paused: enabled,
			} );
		}
	}, [ enabled, isSettingsUpdated, setIsConfirmDialogOpen, recordTracksEvent ] );

	const handleChange = ( checked: boolean ) => {
		setEnabled( checked );
	};

	const handleConfirmation = useCallback( () => {
		updateSettings( {
			subscription_delivery_email_blocked: enabled,
		} );
	}, [ enabled, updateSettings ] );

	const askForConfirmation = useCallback( () => {
		setIsConfirmDialogOpen( true );
	}, [ setIsConfirmDialogOpen ] );

	const handleCancel = useCallback( () => {
		setIsConfirmDialogOpen( false );
		setEnabled( originalState );
	}, [ setIsConfirmDialogOpen, setEnabled, originalState ] );

	const handleSubmit = useCallback(
		( e: React.FormEvent< HTMLFormElement > ) => {
			e.preventDefault();

			if ( enabled ) {
				askForConfirmation();
			} else {
				handleConfirmation();
			}
		},
		[ enabled, askForConfirmation, handleConfirmation ]
	);

	return (
		<>
			<ConfirmationModal
				onCancel={ handleCancel }
				onConfirm={ handleConfirmation }
				isBusy={ isSaving }
				isOpen={ isConfirmDialogOpen }
			/>
			<Card>
				<CardBody>
					<form onSubmit={ handleSubmit }>
						<Stack direction="column" gap="lg" align="start">
							<CheckboxControl
								__nextHasNoMarginBottom
								help={ __(
									'Pause all email updates from sites you’re subscribed to on WordPress.com. This includes newsletters from the sites you follow. You can turn them back on anytime.'
								) }
								label={ __( 'Pause all emails' ) }
								checked={ enabled }
								onChange={ handleChange }
								disabled={ isSaving }
							/>
							<Button
								isBusy={ isSaving }
								variant="primary"
								type="submit"
								disabled={ originalState === enabled }
							>
								{ __( 'Save' ) }
							</Button>
						</Stack>
					</form>
				</CardBody>
			</Card>
		</>
	);
};
