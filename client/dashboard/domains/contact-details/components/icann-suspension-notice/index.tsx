import { resendIcannVerificationEmailMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { domainContactInfoRoute } from '../../../../app-dotcom/routes/domains/domain/contact-info/route';
import Notice, {
	NoticeActionButton,
	RouterNoticeActionLinkButton,
} from '../../../../components/notice';
import { formatDate } from '../../../../utils/datetime';
import type { Domain } from '@automattic/api-core';
import type { ReactNode } from 'react';

function getContactAddressHint() {
	return __(
		'This is your domain’s contact address, which may differ from your WordPress.com account email.'
	);
}

function getPendingSentences( domain: Domain, formattedDeadline: string ) {
	const sentences: ReactNode[] = [];

	if ( domain.domain_registrant_email ) {
		sentences.push(
			createInterpolateElement(
				/* translators: <registrantEmail /> is the email address the ICANN verification email was sent to */
				__( 'We sent a verification email to <registrantEmail />.' ),
				{ registrantEmail: <strong>{ domain.domain_registrant_email }</strong> }
			)
		);
	} else {
		sentences.push(
			__(
				'We sent a verification email to your domain’s contact address, which may differ from your WordPress.com account email.'
			)
		);
	}

	if ( formattedDeadline ) {
		sentences.push(
			createInterpolateElement(
				/* translators: <deadline /> is the date by which the domain must be verified */
				__(
					'Follow the instructions in that email by <deadline /> or your domain will be suspended.'
				),
				{ deadline: <strong>{ formattedDeadline }</strong> }
			)
		);
	} else {
		sentences.push(
			__( 'Follow the instructions in that email or your domain will be suspended.' )
		);
	}

	if ( domain.domain_registrant_email ) {
		sentences.push( getContactAddressHint() );
	}

	sentences.push(
		__(
			'If the address is correct but you can’t find the email, use the button below to resend it.'
		)
	);

	if ( domain.current_user_is_owner ) {
		sentences.push(
			__(
				'If you no longer have access to it, change the contact email address and we’ll send a new verification email.'
			)
		);
	}

	return sentences;
}

function getSuspendedSentences( domain: Domain ) {
	const sentences: ReactNode[] = [
		createInterpolateElement(
			/* translators: <domainName /> is the domain name */
			__( 'We suspended <domainName /> because its contact email address wasn’t verified.' ),
			{ domainName: <strong>{ domain.domain }</strong> }
		),
	];

	if ( domain.domain_registrant_email ) {
		sentences.push(
			createInterpolateElement(
				/* translators: <registrantEmail /> is the email address the ICANN verification email was sent to */
				__( 'To reactivate it, open the verification email we sent to <registrantEmail />.' ),
				{ registrantEmail: <strong>{ domain.domain_registrant_email }</strong> }
			)
		);
	} else {
		sentences.push(
			__(
				'To reactivate it, open the verification email we sent to your domain’s contact address, which may differ from your WordPress.com account email.'
			)
		);
	}

	if ( domain.current_user_is_owner ) {
		sentences.push(
			__(
				'If you no longer have access to that address, change it and we’ll send a new verification email.'
			)
		);
	}

	return sentences;
}

export default function IcannSuspensionNotice( { domain }: { domain: Domain } ) {
	const domainName = domain.domain;
	const locale = useLocale();
	const resendIcannVerificationEmail = useMutation(
		withSnackbar( resendIcannVerificationEmailMutation( domainName ), {
			success: __(
				'Verification email sent! It should arrive within a few minutes. Please check your inbox and follow the instructions to verify your domain name.'
			),
			error: { source: 'server' },
		} )
	);
	const { recordTracksEvent } = useAnalytics();

	const onClick = () => {
		recordTracksEvent( 'calypso_dashboard_domains_icann_suspension_notice_resend_email', {
			domain_name: domainName,
		} );

		resendIcannVerificationEmail.mutate( undefined, {
			onSuccess: () => {
				recordTracksEvent(
					'calypso_dashboard_domains_icann_suspension_notice_resend_email_success',
					{
						domain_name: domainName,
					}
				);
			},
			onError: ( error ) => {
				recordTracksEvent( 'calypso_dashboard_domains_icann_suspension_notice_resend_email_error', {
					domain_name: domainName,
					error_message: error.message,
				} );
			},
		} );
	};

	const isSuspended = domain.is_icann_verification_suspended;
	const deadline = domain.contact_verification_deadline
		? new Date( domain.contact_verification_deadline )
		: null;
	// Suspension runs in a twice-daily batch, so a domain can outlive its deadline for a few hours.
	const formattedDeadline =
		deadline && deadline > new Date() ? formatDate( deadline, locale, { dateStyle: 'long' } ) : '';

	const sentences = isSuspended
		? getSuspendedSentences( domain )
		: getPendingSentences( domain, formattedDeadline );

	return (
		<Notice
			variant="error"
			title={ isSuspended ? __( 'Domain name suspended' ) : __( 'Email verification required' ) }
			actions={
				<>
					<NoticeActionButton
						variant="solid"
						onClick={ onClick }
						disabled={ resendIcannVerificationEmail.isPending }
						loading={ resendIcannVerificationEmail.isPending }
					>
						{ __( 'Resend email' ) }
					</NoticeActionButton>
					{ domain.current_user_is_owner && (
						<RouterNoticeActionLinkButton
							variant="outline"
							to={ domainContactInfoRoute.fullPath }
							params={ { domainName } }
							onClick={ () =>
								recordTracksEvent(
									'calypso_dashboard_domains_icann_suspension_notice_change_email_click',
									{ domain_name: domainName }
								)
							}
						>
							{ __( 'Change email address' ) }
						</RouterNoticeActionLinkButton>
					) }
				</>
			}
		>
			<Text>
				{ sentences.map( ( sentence, index ) => (
					<span key={ index }>
						{ index > 0 && ' ' }
						{ sentence }
					</span>
				) ) }
			</Text>
		</Notice>
	);
}
