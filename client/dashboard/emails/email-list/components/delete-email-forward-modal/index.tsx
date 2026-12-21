import { deleteEmailForwardMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useEffect } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Text } from '../../../../components/text';
import type { Email } from '../../../types';
import type { RenderModalProps } from '@wordpress/dataviews';

export default function DeleteEmailForwardModal( {
	items,
	closeModal,
	onActionPerformed,
}: RenderModalProps< Email > ) {
	const email = items[ 0 ];
	const { mutateAsync: deleteEmailForward, isPending } = useMutation(
		withSnackbar( deleteEmailForwardMutation(), {
			success: sprintf(
				/* translators: %1$s is the email and %2$s is the forwarding destination address. */
				__( 'Forwarder from %1$s to %2$s has been removed.' ),
				email.emailAddress,
				email.forwardingTo as string
			),
		} )
	);
	const { createErrorNotice } = useDispatch( noticesStore );
	const { recordTracksEvent } = useAnalytics();

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_emails_action_click', {
			action_id: 'delete-email-forward',
		} );
	}, [ recordTracksEvent ] );

	const mailbox = email.emailAddress.split( '@' )[ 0 ];
	const onConfirm = async () => {
		recordTracksEvent( 'calypso_dashboard_emails_action_confirm_click', {
			action_id: 'delete-email-forward',
		} );
		try {
			await deleteEmailForward( {
				domainName: email.domainName,
				mailbox,
				destination: email.forwardingTo as string,
			} );
			onActionPerformed?.( items );
			closeModal?.();
		} catch ( _e ) {
			createErrorNotice(
				sprintf(
					/* translators: %1$s is the email and %2$s is the forwarding destination address. */
					__( 'Failed to remove forwarder from %1$s to %2$s. Please try again.' ),
					email.emailAddress,
					email.forwardingTo as string
				),
				{ type: 'snackbar' }
			);
		}
	};

	const handleCancel = () => {
		recordTracksEvent( 'calypso_dashboard_emails_action_cancel_click', {
			action_id: 'delete-email-forward',
		} );
		closeModal?.();
	};
	return (
		<Stack direction="column" gap="lg">
			<Text>
				{ sprintf(
					/* translators: %1$s is the email and %2$s is the forwarding destination address. */
					__( 'Emails sent to %1$s address will no longer be forwarded to %2$s.' ),
					email.emailAddress,
					email.forwardingTo ?? ''
				) }
			</Text>
			<Stack gap="sm" align="center" justify="right">
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					onClick={ handleCancel }
					disabled={ isPending }
					accessibleWhenDisabled
				>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ onConfirm }
					isBusy={ isPending }
					disabled={ isPending }
					accessibleWhenDisabled
					isDestructive
				>
					{ __( 'Remove' ) }
				</Button>
			</Stack>
		</Stack>
	);
}
