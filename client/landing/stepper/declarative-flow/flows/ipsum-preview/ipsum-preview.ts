import { IPSUM_PREVIEW_FLOW } from '@automattic/onboarding';
import { __ } from '@wordpress/i18n';
import { STEPS } from '../../internals/steps';
import type { FlowV2, SubmitHandler } from '../../internals/types';

function initialize() {
	return [ STEPS.IPSUM_PREVIEW_CREATE ];
}

const ipsumPreviewFlow: FlowV2< typeof initialize > = {
	name: IPSUM_PREVIEW_FLOW,
	get title() {
		return __( 'Preview site' );
	},
	isSignupFlow: false,
	initialize,

	useStepNavigation() {
		const submit: SubmitHandler< typeof initialize > = ( { slug, providedDependencies } ) => {
			switch ( slug ) {
				case STEPS.IPSUM_PREVIEW_CREATE.slug:
					return window.location.assign( providedDependencies.claimUrl );
			}
		};

		return { submit };
	},
};

export default ipsumPreviewFlow;
