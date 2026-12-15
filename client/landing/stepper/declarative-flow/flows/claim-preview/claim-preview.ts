import { browserLocation } from '@automattic/calypso-url';
import { CLAIM_PREVIEW_FLOW } from '@automattic/onboarding';
import { __ } from '@wordpress/i18n';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import { STEPS } from '../../internals/steps';
import type { FlowV2, SubmitHandler } from '../../internals/types';

let claimSecret: string | null = null;

/**
 * Moves the secret out of the address, so analytics and the browser history don't keep it.
 */
function takeClaimSecretFromUrl() {
	const { hash, pathname, search } = window.location;
	const secret = new URLSearchParams( hash.slice( 1 ) ).get( 'claim' );

	if ( secret ) {
		claimSecret = secret;
		window.history.replaceState( window.history.state, '', pathname + search );
	}
}

function initialize() {
	takeClaimSecretFromUrl();

	// The path covers a reload, when the secret is already in the cookie.
	if ( claimSecret || window.location.pathname.endsWith( `/${ STEPS.OPEN_PREVIEW.slug }` ) ) {
		return [ STEPS.OPEN_PREVIEW ];
	}

	return stepsWithRequiredLogin( [ STEPS.CLAIM_PREVIEW ] );
}

const claimPreviewFlow: FlowV2< typeof initialize > = {
	name: CLAIM_PREVIEW_FLOW,
	title: __( 'Keep your site' ),
	isSignupFlow: true,
	initialize,

	useStepsProps() {
		return { [ STEPS.OPEN_PREVIEW.slug ]: { claimSecret } };
	},

	useStepNavigation() {
		const submit: SubmitHandler< typeof initialize > = ( { providedDependencies } ) => {
			const url = new URL( providedDependencies.url, window.location.origin );

			// The launch flow opens on this host, so development and Calypso Live builds stay there.
			browserLocation.replace(
				url.pathname.startsWith( '/setup/' ) ? url.pathname + url.search : url.href
			);
		};

		return { submit };
	},
};

export default claimPreviewFlow;
