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
	// Before the redirect to `/start`, which drops the fragment.
	const hasSecret = stashClaimSecretFromUrl();

	// The link someone was given shows them their site, with no account. The site's own "Keep this
	// site" link, which has no secret, is the one that claims it.
	if ( hasSecret || window.location.pathname.endsWith( `/${ STEPS.OPEN_CLAIM_PREVIEW.slug }` ) ) {
		return [ STEPS.OPEN_CLAIM_PREVIEW ];
	}

	return stepsWithRequiredLogin( [ STEPS.CLAIM_PREVIEW ] );
}

const claimPreviewFlow: FlowV2< typeof initialize > = {
	name: CLAIM_PREVIEW_FLOW,
	title: __( 'Keep your site' ),
	isSignupFlow: true,
	initialize,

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
