import { browserLocation } from '@automattic/calypso-url';
import { ANONYMOUS_PREVIEW_FLOW } from '@automattic/onboarding';
import { __ } from '@wordpress/i18n';
import { rememberAnonymousPreview } from 'calypso/landing/stepper/utils/anonymous-preview';
import { STEPS } from '../../internals/steps';
import type { FlowV2, SubmitHandler } from '../../internals/types';

const STEPS_LIST = [ STEPS.ANONYMOUS_PREVIEW_PROMPT, STEPS.ANONYMOUS_PREVIEW ];

/**
 * Neither step needs an account: the preview belongs to the landing page app's machine owner until
 * someone claims it through its claim link, which is where they sign up or log in.
 */
function initialize() {
	return STEPS_LIST;
}

const anonymousPreviewFlow: FlowV2< typeof initialize > = {
	name: ANONYMOUS_PREVIEW_FLOW,
	get title() {
		return __( 'Build a site' );
	},
	isSignupFlow: false,
	initialize,

	useStepNavigation( _currentStep, navigate ) {
		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;

			switch ( slug ) {
				case STEPS.ANONYMOUS_PREVIEW_PROMPT.slug:
					// In memory only: the claim link in it holds the claim secret.
					rememberAnonymousPreview( providedDependencies );
					return navigate( STEPS.ANONYMOUS_PREVIEW.slug );

				case STEPS.ANONYMOUS_PREVIEW.slug:
					if ( providedDependencies.action === 'keep' ) {
						// A full page load, so the claim flow starts clean and reads the secret from the
						// fragment before anything else touches the address.
						return browserLocation.assign( providedDependencies.claimUrl );
					}
					return navigate( STEPS.ANONYMOUS_PREVIEW_PROMPT.slug );
			}
		};

		return { submit };
	},
};

export default anonymousPreviewFlow;
