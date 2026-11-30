/**
 * Before the agency step continues, checks whether an agency with the same URL
 * already exists, and if so asks the visitor to get an invite or contact
 * support. Automatticians and proxied visitors can bypass the check. Ported from signup-v2's contact form, with
 * the same Tracks events.
 */
import { Button, ExternalLink, Modal } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
	isAgencyUrlExists,
	isDeniedNonUniqueDomain,
} from 'calypso/a8c-for-agencies/components/form/utils';
import UserContactSupportModalForm from 'calypso/a8c-for-agencies/components/user-contact-support-modal-form';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { canSeeInternalFlags, useInternalFlagsReason } from '../components/internal-flags';
import type { SignupContext } from './use-signup-context';
import type { SignupData } from '../lib/signup-data';

export type InternalFlags = { bypassDuplicateCheck?: boolean };

export default function useDuplicateAgencyCheck(
	onContinue: ( data: SignupData, flags: InternalFlags ) => void,
	// Fetched when the signup opens, so it's ready by the agency step.
	signupContext: SignupContext | null
) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const showInternalFlags = canSeeInternalFlags( signupContext );
	const internalFlagsReason = useInternalFlagsReason( signupContext );
	const nonUniqueDomains = useMemo(
		() => new Set( signupContext?.non_unique_domains ?? [] ),
		[ signupContext?.non_unique_domains ]
	);

	const [ showDuplicateModal, setShowDuplicateModal ] = useState( false );
	const [ showSupportForm, setShowSupportForm ] = useState( false );
	const pending = useRef< SignupData | null >( null );

	const check = useCallback(
		async ( data: SignupData ) => {
			const agencyUrl = data.agencyUrl.trim();

			// Common domains can't match an agency meaningfully, so they skip the check.
			if ( isDeniedNonUniqueDomain( agencyUrl, nonUniqueDomains ) ) {
				dispatch(
					recordTracksEvent( 'calypso_a4a_agency_signup_form_non_unique_domain_skipped', {
						agency_url: agencyUrl,
					} )
				);
				onContinue( data, {} );
				return;
			}

			try {
				if ( ! ( await isAgencyUrlExists( agencyUrl ) ) ) {
					onContinue( data, {} );
					return;
				}
			} catch {
				// If the check fails, let the signup continue.
				onContinue( data, {} );
				return;
			}

			pending.current = data;
			setShowDuplicateModal( true );
			dispatch(
				recordTracksEvent( 'calypso_a4a_agency_signup_form_duplicate_agency_warning_dialog_view', {
					agency_url: agencyUrl,
				} )
			);
		},
		[ dispatch, nonUniqueDomains, onContinue ]
	);

	const closeDuplicateModal = () => {
		setShowDuplicateModal( false );
		dispatch(
			recordTracksEvent( 'calypso_a4a_agency_signup_form_duplicate_agency_warning_cancel_clicked' )
		);
	};

	const contactSupport = () => {
		setShowDuplicateModal( false );
		setShowSupportForm( true );
		dispatch(
			recordTracksEvent( 'calypso_a4a_agency_signup_form_duplicate_agency_warning_support_clicked' )
		);
	};

	const bypass = () => {
		dispatch( recordTracksEvent( 'calypso_a4a_agency_signup_form_internal_flags_bypass_clicked' ) );
		setShowDuplicateModal( false );
		if ( pending.current ) {
			onContinue( pending.current, { bypassDuplicateCheck: true } );
		}
	};

	const data = pending.current;
	const dialogs = (
		<>
			{ showDuplicateModal && data && (
				<Modal
					className="a4a-signup-v3-modal"
					size="small"
					onRequestClose={ closeDuplicateModal }
					title={ translate( 'Your agency may already be here' ) }
				>
					<p className="a4a-signup-v3-modal-text">
						{ translate(
							'We found an agency at {{strong}}%(domain)s{{/strong}}. Ask its owner to {{link}}invite you to the team{{/link}}. Not sure who that is? Our support team can help.',
							{
								args: { domain: data.agencyUrl.trim().replace( /^https?:\/\/(www\.)?/, '' ) },
								components: {
									strong: <strong />,
									link: (
										<ExternalLink
											href="https://agencieshelp.automattic.com/knowledge-base/invite-team-members/"
											children={ null }
										/>
									),
								},
							}
						) }
					</p>
					{ showInternalFlags && (
						<p className="a4a-signup-v3-modal-internal">
							{ internalFlagsReason }{ ' ' }
							<Button variant="link" onClick={ bypass }>
								{ translate( 'Create a new agency anyway' ) }
							</Button>
						</p>
					) }
					<div className="a4a-signup-v3-modal-actions">
						<Button __next40pxDefaultSize variant="secondary" onClick={ closeDuplicateModal }>
							{ translate( 'Change my details' ) }
						</Button>
						<Button __next40pxDefaultSize variant="primary" onClick={ contactSupport }>
							{ translate( 'Contact support' ) }
						</Button>
					</div>
				</Modal>
			) }
			{ showSupportForm && data && (
				<UserContactSupportModalForm
					onClose={ () => setShowSupportForm( false ) }
					defaultMessage={
						translate(
							'I tried to sign up for Automattic for Agencies with the agency name "%(agencyName)s" (%(agencyUrl)s) but was told my agency may already exist. I need help getting access.',
							{ args: { agencyName: data.agencyName, agencyUrl: data.agencyUrl } }
						) as string
					}
					anonymousAtSignup={ {
						name: `${ data.firstName } ${ data.lastName }`.trim(),
						email: data.email,
						agencyName: data.agencyName,
						agencyUrl: data.agencyUrl,
					} }
				/>
			) }
		</>
	);

	return { check, dialogs };
}
