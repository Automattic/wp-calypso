import { type UserSettings } from '@automattic/api-core';
import {
	isAutomatticianQuery,
	readEmailSettingsMutation,
	readEmailSettingsQuery,
	userSettingsMutation,
	userSettingsQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { CheckboxControl, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState, useCallback } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../components/card';
import { CurrentSubscriptions } from '../current-subscriptions';
import { ConfirmationModal } from '../pause-all-emails-confirmation-modal';

const isAllWpcomEmailsDisabled = ( settings: UserSettings ) => {
	return settings.subscription_delivery_email_blocked === true;
};

export const PauseAllEmails = () => {
	const { data: isAutomattician } = useSuspenseQuery( isAutomatticianQuery() );
	const { data: settings } = useSuspenseQuery( userSettingsQuery() );
	// Not suspended on, so that pausing keeps working when this fails.
	const { data: emailSettings } = useQuery( {
		...readEmailSettingsQuery(),
		enabled: ! isAutomattician,
	} );
	const { recordTracksEvent } = useAnalytics();
	const [ enabled, setEnabled ] = useState( isAllWpcomEmailsDisabled( settings ) );

	const areCurrentEmailsOff = emailSettings?.current_subscriptions_off;
	// Readers who can turn off their current emails separately get a block that lasts instead of the pause.
	const canBlock = typeof areCurrentEmailsOff === 'boolean';
	// Set while there's an unsaved change, so that a late reply can't turn the pause a reader chose into a block.
	const [ isBlockChange, setIsBlockChange ] = useState< boolean >();
	const isLastingBlock = isBlockChange ?? canBlock;

	const pauseMutation = useMutation(
		withSnackbar( userSettingsMutation(), {
			success: enabled ? __( 'All emails paused.' ) : __( 'All emails unpaused.' ),
			error: __( 'Failed to pause all emails.' ),
		} )
	);
	const blockMutation = useMutation(
		withSnackbar( readEmailSettingsMutation(), {
			success: enabled ? __( 'All emails blocked.' ) : __( 'All emails unblocked.' ),
			error: enabled ? __( 'Failed to block all emails.' ) : __( 'Failed to unblock all emails.' ),
		} )
	);
	const { mutate: updateSettings } = pauseMutation;
	const { mutate: updateBlock } = blockMutation;
	const isSaving = pauseMutation.isPending || blockMutation.isPending;

	const originalState = isAllWpcomEmailsDisabled( settings );
	const isPauseDisallowed = isAutomattician && enabled;
	const [ isConfirmDialogOpen, setIsConfirmDialogOpen ] = useState( false );

	const handleChange = ( checked: boolean ) => {
		setEnabled( checked );
		setIsBlockChange( checked === originalState ? undefined : isLastingBlock );
	};

	const handleConfirmation = useCallback( () => {
		if ( isPauseDisallowed ) {
			return;
		}

		const onSuccess = () => {
			setIsConfirmDialogOpen( false );
			setIsBlockChange( undefined );
			recordTracksEvent( 'calypso_dashboard_notifications_pause_all_emails', {
				all_emails_paused: enabled,
			} );
		};

		if ( isLastingBlock ) {
			updateBlock( { block_all_emails: enabled }, { onSuccess } );
			return;
		}

		updateSettings( { subscription_delivery_email_blocked: enabled }, { onSuccess } );
	}, [
		enabled,
		isLastingBlock,
		isPauseDisallowed,
		recordTracksEvent,
		updateBlock,
		updateSettings,
	] );

	const askForConfirmation = useCallback( () => {
		setIsConfirmDialogOpen( true );
	}, [ setIsConfirmDialogOpen ] );

	const handleCancel = useCallback( () => {
		setIsConfirmDialogOpen( false );
		setEnabled( originalState );
		setIsBlockChange( undefined );
	}, [ setIsConfirmDialogOpen, setEnabled, originalState ] );

	const handleSubmit = useCallback(
		( e: React.FormEvent< HTMLFormElement > ) => {
			e.preventDefault();

			if ( isPauseDisallowed ) {
				return;
			}

			if ( enabled ) {
				askForConfirmation();
			} else {
				handleConfirmation();
			}
		},
		[ enabled, isPauseDisallowed, askForConfirmation, handleConfirmation ]
	);

	const getHelp = () => {
		if ( isAutomattician ) {
			return __( 'Automatticians can resume email updates, but cannot pause all emails.' );
		}

		if ( isLastingBlock ) {
			return __(
				'No site can send you subscription emails, and no one can sign up this address, including you. Use this if someone else keeps signing you up. You’ll still get emails about your account and your own sites.'
			);
		}

		return __(
			'Pause all email updates from sites you’re subscribed to on WordPress.com. This includes newsletters from the sites you follow. You can turn them back on anytime.'
		);
	};

	return (
		<>
			{ isLastingBlock && ! originalState && (
				<CurrentSubscriptions isTurnedOff={ areCurrentEmailsOff === true } />
			) }
			<ConfirmationModal
				isLastingBlock={ isLastingBlock }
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
								help={ getHelp() }
								label={ isLastingBlock ? __( 'Block all emails' ) : __( 'Pause all emails' ) }
								checked={ enabled }
								onChange={ handleChange }
								disabled={ isSaving || ( isAutomattician && ! originalState ) }
							/>
							<Button
								isBusy={ isSaving }
								variant="primary"
								type="submit"
								disabled={ originalState === enabled || isPauseDisallowed }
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
