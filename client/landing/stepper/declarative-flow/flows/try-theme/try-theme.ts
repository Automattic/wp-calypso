import { browserLocation } from '@automattic/calypso-url';
import { TRY_THEME_FLOW } from '@automattic/onboarding';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import type {
	FlowV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

const STEPS_LIST = stepsWithRequiredLogin( [ STEPS.TRY_THEME_BUILD ] );

/**
 * "Try this theme" from the theme showcase: `/setup/try-theme?theme=<slug>[&style_variation=<slug>]`
 * makes a new preview site with the theme active.
 *
 * A visitor who isn't signed in signs up or logs in first, in Stepper's own account step, and comes
 * back here with the same query. The new site opens in its dashboard Overview.
 */
function initialize() {
	return STEPS_LIST;
}

const tryTheme: FlowV2< typeof initialize > = {
	name: TRY_THEME_FLOW,
	isSignupFlow: true,
	__experimentalUseBuiltinAuth: true,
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
