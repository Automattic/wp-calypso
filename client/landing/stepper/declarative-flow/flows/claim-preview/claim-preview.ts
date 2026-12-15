import { browserLocation } from '@automattic/calypso-url';
import { CLAIM_PREVIEW_FLOW } from '@automattic/onboarding';
import { __ } from '@wordpress/i18n';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import { STEPS } from '../../internals/steps';
import type { FlowV2, SubmitHandler } from '../../internals/types';

function initialize() {
	return stepsWithRequiredLogin( [ STEPS.CLAIM_PREVIEW ] );
}

const claimPreviewFlow: FlowV2< typeof initialize > = {
	name: CLAIM_PREVIEW_FLOW,
	title: __( 'Keep your site' ),
	isSignupFlow: true,
	initialize,

	useStepNavigation() {
		const submit: SubmitHandler< typeof initialize > = ( { providedDependencies } ) => {
			const { href, pathname, search } = new URL( providedDependencies.launchUrl );

			// Stay on this host, so development and Calypso Live builds open their own launch flow.
			browserLocation.replace( pathname.startsWith( '/setup/' ) ? pathname + search : href );
		};

		return { submit };
	},
};

export default claimPreviewFlow;
