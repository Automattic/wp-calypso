import { useQueryClient } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { useEffect } from 'react';
import { AUTH_QUERY_KEY, useAuth } from '../../../../app/auth';
import { Notice, NoticeActionButton } from '../../../../components/notice';
import { formatCooldown } from '../../../../utils/email-verification-resend';
import { useEmailVerificationResend } from '../../../hooks/use-email-verification-resend';

export default function EmailVerificationNotice() {
	const { user } = useAuth();
	const queryClient = useQueryClient();
	const { resend, isResending, secondsUntilResend } = useEmailVerificationResend( {
		originalEmail: user.email,
		isEmailChangePending: false,
		errorMessage: __( 'Failed to resend verification email.' ),
	} );
	const isAwaitingResend = secondsUntilResend > 0;

	// People verify in another tab, so check again when they come back to this one.
	useEffect( () => {
		const refreshUser = () => queryClient.invalidateQueries( { queryKey: AUTH_QUERY_KEY } );
		window.addEventListener( 'focus', refreshUser );
		return () => window.removeEventListener( 'focus', refreshUser );
	}, [ queryClient ] );

	return (
		<Notice
			variant="warning"
			title={ __( 'Verify your email' ) }
			actions={
				<NoticeActionButton
					variant="solid"
					onClick={ resend }
					disabled={ isAwaitingResend || isResending }
					loading={ isResending }
				>
					{ isAwaitingResend
						? sprintf(
								/* translators: %s is a countdown to when the email can be resent, e.g. 4:59 */
								__( 'Resend email (%s)' ),
								formatCooldown( secondsUntilResend )
							)
						: __( 'Resend email' ) }
				</NoticeActionButton>
			}
		>
			{ __( 'You need to verify your email address before you can sign in with a QR code.' ) }
		</Notice>
	);
}
