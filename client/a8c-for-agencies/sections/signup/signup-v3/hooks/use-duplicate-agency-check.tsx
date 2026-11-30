/**
 * Before the agency step continues, checks whether an agency with the same URL
 * already exists, and if so asks the visitor to get an invite or contact
 * support. Automatticians and proxied visitors can bypass the check and choose
 * not to send the signup to HubSpot. Ported from signup-v2's contact form, with
 * the same Tracks events.
 */
import {
	Button,
	CheckboxControl,
	ExternalLink,
	Modal,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
	isAgencyUrlExists,
	isDeniedNonUniqueDomain,
} from 'calypso/a8c-for-agencies/components/form/utils';
import UserContactSupportModalForm from 'calypso/a8c-for-agencies/components/user-contact-support-modal-form';
import { ButtonStack } from 'calypso/dashboard/components/button-stack';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import type { SignupContext } from './use-signup-context';
import type { SignupData } from '../lib/signup-data';

export type InternalFlags = { skipHubspot?: boolean; bypassDuplicateCheck?: boolean };

export default function useDuplicateAgencyCheck(
	onContinue: ( data: SignupData, flags: InternalFlags ) => void,
	// Fetched when the signup opens, so it's ready by the agency step.
	signupContext: SignupContext | null
) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const showInternalFlags =
		signupContext?.is_automattician === true || signupContext?.is_proxied === true;
	const nonUniqueDomains = useMemo(
		() => new Set( signupContext?.non_unique_domains ?? [] ),
		[ signupContext?.non_unique_domains ]
	);

	const [ skipHubspot, setSkipHubspot ] = useState( true );
	const [ showDuplicateModal, setShowDuplicateModal ] = useState( false );
	const [ showSupportForm, setShowSupportForm ] = useState( false );
	const pending = useRef< SignupData | null >( null );

	const flags = useCallback(
		( extra: InternalFlags = {} ): InternalFlags =>
			showInternalFlags ? { skipHubspot, ...extra } : extra,
		[ showInternalFlags, skipHubspot ]
	);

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
				onContinue( data, flags() );
				return;
			}

			try {
				if ( ! ( await isAgencyUrlExists( agencyUrl ) ) ) {
					onContinue( data, flags() );
					return;
				}
			} catch {
				// If the check fails, let the signup continue.
				onContinue( data, flags() );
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
		[ dispatch, flags, nonUniqueDomains, onContinue ]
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
			onContinue( pending.current, flags( { bypassDuplicateCheck: true } ) );
		}
	};

	const toggleSkipHubspot = ( checked: boolean ) => {
		setSkipHubspot( checked );
		dispatch(
			recordTracksEvent( 'calypso_a4a_agency_signup_form_internal_flags_skip_hubspot_toggled', {
				checked,
			} )
		);
	};

	const internalFlagsReason = () => {
		if ( signupContext?.is_proxied && signupContext?.is_automattician ) {
			return translate(
				"You're seeing these options because you're proxied AND logged into an A11n-owned WordPress.com account."
			);
		}
		if ( signupContext?.is_proxied ) {
			return translate( "You're seeing these options because you're proxied." );
		}
		return translate(
			"You're seeing these options because you're logged into an A11n-owned WordPress.com account."
		);
	};

	const internalFlagsFields = (
		<>
			<Text>
				<strong>{ translate( 'Internal Flags' ) }</strong>
			</Text>
			<Text className="a4a-signup-v3-internal-flags-reason">
				<em>{ internalFlagsReason() }</em>
			</Text>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ translate( "Don't send this signup to HubSpot" ) }
				checked={ skipHubspot }
				onChange={ toggleSkipHubspot }
			/>
		</>
	);
	const internalFlags = showInternalFlags ? (
		<div className="a4a-signup-v3-internal-flags">{ internalFlagsFields }</div>
	) : null;

	const data = pending.current;
	const dialogs = (
		<>
			{ showDuplicateModal && (
				<Modal
					isDismissible
					size="medium"
					onRequestClose={ closeDuplicateModal }
					title={ translate(
						'It looks like your agency may already be part of Automattic for Agencies.'
					) }
				>
					<VStack spacing={ 8 }>
						<Text>
							{ translate(
								"To get access, ask your agency owner to {{link}}invite you as a team member{{/link}}. If you're not sure who that is or need help, contact support.",
								{
									components: {
										link: (
											<ExternalLink
												href="https://agencieshelp.automattic.com/knowledge-base/invite-team-members/"
												children={ null }
											/>
										),
									},
								}
							) }
						</Text>
						{ showInternalFlags && (
							<div className="a4a-signup-v3-internal-flags">
								{ internalFlagsFields }
								<Button variant="secondary" onClick={ bypass }>
									{ translate( 'Bypass and create new agency anyway' ) }
								</Button>
							</div>
						) }
						<ButtonStack justify="flex-end">
							<Button variant="secondary" onClick={ closeDuplicateModal }>
								{ translate( 'Cancel' ) }
							</Button>
							<Button variant="primary" onClick={ contactSupport }>
								{ translate( 'Contact support' ) }
							</Button>
						</ButtonStack>
					</VStack>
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

	return { check, internalFlags, dialogs };
}
