import { browserLocation } from '@automattic/calypso-url';
import { CLAIM_PREVIEW_FLOW } from '@automattic/onboarding';
import { __ } from '@wordpress/i18n';
import { stashClaimSecretFromUrl } from '../../../utils/claim-preview-secret';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import { STEPS } from '../../internals/steps';
import type { FlowV2, SubmitHandler } from '../../internals/types';

/**
 * Where the new owner goes after a claim: the launch flow WordPress.com names, on this host so a
 * claim made on a development or Calypso Live build stays there, marked so it greets them.
 */
export function getClaimedLaunchUrl( launchUrl: string ): string {
	const url = new URL( launchUrl, window.location.origin );
	url.searchParams.set( 'claimed', '1' );

	return url.pathname.startsWith( '/setup/' ) ? url.pathname + url.search : url.href;
}

function initialize() {
	// Before the login check, which reloads the page without the fragment.
	stashClaimSecretFromUrl();

	return stepsWithRequiredLogin( [ STEPS.CLAIM_PREVIEW ] );
}

const claimPreviewFlow: FlowV2< typeof initialize > = {
	name: CLAIM_PREVIEW_FLOW,
	title: __( 'Keep your site' ),
	isSignupFlow: true,
	__experimentalUseBuiltinAuth: true,
	initialize,

	useStepsProps() {
		return {
			user: {
				headerText: __( 'Keep your site' ),
				subHeaderText: __(
					'Create a free WordPress.com account, or log in, and this site becomes yours.'
				),
			},
		};
	},

	useStepNavigation() {
		const submit: SubmitHandler< typeof initialize > = ( { slug, providedDependencies } ) => {
			switch ( slug ) {
				case STEPS.CLAIM_PREVIEW.slug:
					return browserLocation.replace( getClaimedLaunchUrl( providedDependencies.launchUrl ) );
			}
		};

		return { submit };
	},
};

export default claimPreviewFlow;
