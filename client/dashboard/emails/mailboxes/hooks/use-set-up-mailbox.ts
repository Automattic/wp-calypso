import { isWpError } from '@automattic/api-core';
import { createTitanMailboxMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useAnalytics } from '../../../app/analytics';
import { mailboxesReadyRoute } from '../../../app/router/emails';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { useDomainFromUrlParam } from '../../hooks/use-domain-from-url-param';
import {
	FIELD_MAILBOX,
	FIELD_PASSWORD,
	FIELD_PASSWORD_RESET_EMAIL,
} from '../utils/mailbox-form-constants';
import { MailboxOperations } from '../utils/mailbox-operations';

export const useSetUpMailbox = () => {
	const { recordTracksEvent } = useAnalytics();
	const { createErrorNotice } = useDispatch( noticesStore );
	const router = useRouter();
	const { domainName } = useDomainFromUrlParam();
	const { mutateAsync: createTitanMailbox } = useMutation(
		withSnackbar( createTitanMailboxMutation(), {
			success: __( 'The mailbox has been successfully set up.' ),
		} )
	);

	const setUpMailbox = async ( {
		mailboxOperations,
		onFinally,
	}: {
		mailboxOperations: MailboxOperations;
		onFinally: () => void;
	} ) => {
		const [ mailbox ] = mailboxOperations.mailboxes;

		try {
			const localPart = mailbox.getFieldValue< string >( FIELD_MAILBOX )?.toLowerCase() || '';
			await createTitanMailbox( {
				domainName,
				name: '',
				mailbox: localPart,
				password: mailbox.getFieldValue( FIELD_PASSWORD ) || '',
				passwordResetEmail: mailbox.getFieldValue( FIELD_PASSWORD_RESET_EMAIL ) || '',
				isAdmin: false,
			} );

			recordTracksEvent( 'calypso_dashboard_emails_setup_mailbox_success', {
				domainName,
			} );

			router.navigate( {
				to: mailboxesReadyRoute.to,
				params: {
					domain: domainName,
				},
				search: {
					mailboxes: localPart,
				},
			} );
		} catch ( error: unknown ) {
			recordTracksEvent( 'calypso_dashboard_emails_setup_mailbox_failure', {
				domainName,
				error: isWpError( error ) ? error.message : String( error ),
			} );

			createErrorNotice(
				isWpError( error )
					? sprintf(
							// Translators: %(error)s is the error message.
							__( 'The mailbox setup failed: %(error)s' ),
							{ error: error.message }
						)
					: __( 'The mailbox setup failed.' ),
				{ type: 'snackbar' }
			);
		}

		onFinally();
	};

	return setUpMailbox;
};
