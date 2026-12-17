import { browserLocation } from '@automattic/calypso-url';
import { TRY_THEME_FLOW } from '@automattic/onboarding';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import type {
	FlowV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

const STEPS_LIST = [ STEPS.TRY_THEME_BUILD ];

/**
 * "Try this theme" from the theme showcase: `/setup/try-theme?theme=<slug>[&style_variation=<slug>]`
 * makes a new preview site with the theme active.
 *
 * Signed in, the visitor goes to its dashboard Overview. Signed out, they see the preview before
 * any account step, and keep it through /setup/claim-preview, which signs them up and claims it.
 */
function initialize() {
	return STEPS_LIST;
}

const tryTheme: FlowV2< typeof initialize > = {
	name: TRY_THEME_FLOW,
	isSignupFlow: true,
	initialize,

	useStepNavigation() {
		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			// Only reached without a theme to try: back to the showcase to pick one.
			if ( submittedStep.slug === STEPS.TRY_THEME_BUILD.slug ) {
				browserLocation.replace( '/themes' );
			}
		};

		return { submit };
	},
};

export default tryTheme;
