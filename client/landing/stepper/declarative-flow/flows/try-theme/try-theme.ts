import { browserLocation } from '@automattic/calypso-url';
import { TRY_THEME_FLOW } from '@automattic/onboarding';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import type {
	FlowV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

/**
 * "Try this theme": `/setup/try-theme?theme=<slug>[&style_variation=<slug>][&require_account=1]` (see README).
 */
function initialize() {
	const steps = [ STEPS.TRY_THEME_BUILD ];
	return new URLSearchParams( window.location.search ).get( 'require_account' ) === '1'
		? stepsWithRequiredLogin( steps )
		: steps;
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
