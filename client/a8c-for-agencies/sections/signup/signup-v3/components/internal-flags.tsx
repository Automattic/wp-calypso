/**
 * Options only Automatticians and proxied visitors see, shown on the goals
 * step next to the button that sends the signup. Ported from signup-v2's
 * contact form, with the same Tracks event.
 */
import { CheckboxControl } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import type { SignupContext } from '../hooks/use-signup-context';
import type { ReactNode } from 'react';

export function canSeeInternalFlags( context: SignupContext | null ) {
	return context?.is_automattician === true || context?.is_proxied === true;
}

type InternalFlagsUse = 'duplicate-check' | 'hubspot';

// Says who the options are for and what they let you do, so they can't be
// mistaken for part of the signup.
export function useInternalFlagsReason( context: SignupContext | null, use: InternalFlagsUse ) {
	const translate = useTranslate();
	const proxied = context?.is_proxied === true;
	const a11n = context?.is_automattician === true;

	if ( use === 'duplicate-check' ) {
		if ( proxied && a11n ) {
			return translate(
				"Hello Automattician! Because you're proxied and signed in with an Automattic account, you can skip this check."
			);
		}
		if ( proxied ) {
			return translate( "Hello Automattician! Because you're proxied, you can skip this check." );
		}
		return translate(
			"Hello Automattician! Because you're signed in with an Automattic account, you can skip this check."
		);
	}

	if ( proxied && a11n ) {
		return translate(
			"Hello Automattician! Because you're proxied and signed in with an Automattic account, you can keep this signup out of HubSpot."
		);
	}
	if ( proxied ) {
		return translate(
			"Hello Automattician! Because you're proxied, you can keep this signup out of HubSpot."
		);
	}
	return translate(
		"Hello Automattician! Because you're signed in with an Automattic account, you can keep this signup out of HubSpot."
	);
}

// The grey box internal options sit in, here and in the duplicate-agency dialog.
export function InternalFlagsBox( {
	signupContext,
	use,
	children,
}: {
	signupContext: SignupContext | null;
	use: InternalFlagsUse;
	children: ReactNode;
} ) {
	const reason = useInternalFlagsReason( signupContext, use );
	return (
		<div className="a4a-signup-v3-internal-flags">
			<p className="a4a-signup-v3-internal-flags-reason">{ reason }</p>
			{ children }
		</div>
	);
}

type Props = {
	signupContext: SignupContext | null;
	skipHubspot: boolean;
	onSkipHubspotChange: ( checked: boolean ) => void;
};

export default function InternalFlags( {
	signupContext,
	skipHubspot,
	onSkipHubspotChange,
}: Props ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	if ( ! canSeeInternalFlags( signupContext ) ) {
		return null;
	}

	return (
		<InternalFlagsBox signupContext={ signupContext } use="hubspot">
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ translate( "Don't send this signup to HubSpot" ) }
				checked={ skipHubspot }
				onChange={ ( checked ) => {
					onSkipHubspotChange( checked );
					dispatch(
						recordTracksEvent(
							'calypso_a4a_agency_signup_form_internal_flags_skip_hubspot_toggled',
							{ checked }
						)
					);
				} }
			/>
		</InternalFlagsBox>
	);
}
