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

export function canSeeInternalFlags( context: SignupContext | null ) {
	return context?.is_automattician === true || context?.is_proxied === true;
}

export function useInternalFlagsReason( context: SignupContext | null ) {
	const translate = useTranslate();
	if ( context?.is_proxied && context?.is_automattician ) {
		return translate(
			"You're seeing these options because you're proxied AND logged into an A11n-owned WordPress.com account."
		);
	}
	if ( context?.is_proxied ) {
		return translate( "You're seeing these options because you're proxied." );
	}
	return translate(
		"You're seeing these options because you're logged into an A11n-owned WordPress.com account."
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
	const reason = useInternalFlagsReason( signupContext );

	if ( ! canSeeInternalFlags( signupContext ) ) {
		return null;
	}

	return (
		<div className="a4a-signup-v3-internal-flags">
			<p className="a4a-signup-v3-internal-flags-reason">{ reason }</p>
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
		</div>
	);
}
