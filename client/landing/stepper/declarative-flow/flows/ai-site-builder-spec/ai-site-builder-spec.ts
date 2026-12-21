import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { AI_SITE_BUILDER_SPEC_FLOW, ONBOARDING_FLOW } from '@automattic/onboarding';
import { useMemo, useState } from 'react';
import { STEPPER_TRACKS_EVENT_SIGNUP_START } from '../../../constants';
import { isExampleRunsEnabled, parseExampleRunEntry } from '../../../utils/example-run-entry';
import { readStarterHandoff } from '../../../utils/starter-handoff';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import { STEPS } from '../../internals/steps';
import {
	getProcessingErrorReason,
	ProcessingResult,
} from '../../internals/steps-repository/processing-step/constants';
import { FlowV2 } from '../../internals/types';

function initialize() {
	// Check if site-spec feature flag is enabled
	if ( ! config.isEnabled( 'site-spec' ) ) {
		// Redirect to default flow (same as Calypso's 404 behavior)
		browserLocation.assign( `/setup/${ ONBOARDING_FLOW }${ window.location.search }` );
		return [];
	}

	// Check for spec_id parameter - if present, redirect to main ai-site-builder flow
	const queryParams = new URLSearchParams( window.location.search );
	if ( isExampleRunsEnabled() ) {
		const exampleEntry = parseExampleRunEntry( queryParams );
		if ( exampleEntry.kind === 'refused' ) {
			return [ STEPS.SITE_SPEC ];
		}
		// A visitor who filled in a starter's form builds it without an account, unless building
		// without one was refused and sent them to sign up.
		if (
			exampleEntry.kind === 'start' &&
			! exampleEntry.siteId &&
			queryParams.get( 'signup' ) !== '1' &&
			readStarterHandoff( exampleEntry.exampleKey )
		) {
			return [ STEPS.SITE_SPEC, STEPS.ERROR ];
		}
		if ( exampleEntry.kind === 'start' || exampleEntry.kind === 'resume' ) {
			return stepsWithRequiredLogin( [ STEPS.SITE_SPEC, STEPS.ERROR ] );
		}
	}

	const specId = queryParams.get( 'spec_id' );
	const shouldEarlyProvisionSite = queryParams.get( 'early_provision_site' ) === '1';
	const shouldProvisionAtomicSite = queryParams.get( 'provision_target' ) === 'wpcom-atomic';
	const shouldBuildWow = queryParams.get( 'build_wow' ) === '1';
	const shouldImportBlueprint =
		queryParams.get( 'blueprint_archive_import' ) === '1' ||
		queryParams.get( 'blueprint_simple_import' ) === '1';

	if ( specId && ! shouldEarlyProvisionSite && ! shouldProvisionAtomicSite && ! shouldBuildWow ) {
		// Redirect to main ai-site-builder flow preserving query parameters
		browserLocation.replace( `/setup/ai-site-builder?${ queryParams.toString() }` );
		return [];
	}

	// Build-wow builds a site the customer already owns, so it needs a logged-in user and
	// somewhere to land when the build request fails.
	// A build on a preview held for a visitor without an account: the preview's claim cookie, not
	// an account, lets this browser follow it.
	if ( shouldBuildWow && queryParams.get( 'anonymous' ) === '1' ) {
		return [ STEPS.SITE_GENERATION, STEPS.ERROR ];
	}
	if ( shouldBuildWow ) {
		return stepsWithRequiredLogin( [ STEPS.SITE_SPEC, STEPS.SITE_GENERATION, STEPS.ERROR ] );
	}

	// A blueprint run still has work to wait on once the spec is confirmed — the Atomic transfer
	// and the archive restore, or on a Simple site the Playground import. That wait belongs on
	// the standard processing screen, not behind a spec page the customer has already finished with.
	if ( shouldImportBlueprint ) {
		return [ STEPS.SITE_SPEC, STEPS.PROCESSING, STEPS.ERROR ];
	}

	return [ STEPS.SITE_SPEC ];
}

function getStarterFromUrl(): string | null {
	if ( ! isExampleRunsEnabled() ) {
		return null;
	}
	const entry = parseExampleRunEntry( window.location.search );
	return entry.kind === 'start' ? entry.exampleKey : null;
}

const aiSiteBuilderSpec: FlowV2< typeof initialize > = {
	name: AI_SITE_BUILDER_SPEC_FLOW,
	isSignupFlow: true,
	__experimentalUseBuiltinAuth: true,
	initialize,
	useTracksEventProps() {
		// Read once: the steps take `starter` out of the URL, and new properties would record
		// a second signup start.
		const [ starter ] = useState( getStarterFromUrl );

		return useMemo( () => {
			const signupStartProperties: Record< string, string > = starter ? { starter } : {};
			return {
				isLoading: false,
				eventsProperties: { [ STEPPER_TRACKS_EVENT_SIGNUP_START ]: signupStartProperties },
			};
		}, [ starter ] );
	},
	useStepNavigation: ( currentStepSlug, navigate ) => {
		return {
			submit: ( submittedStep ) => {
				switch ( submittedStep.slug ) {
					case 'site-spec':
						if ( submittedStep.providedDependencies?.buildWowError ) {
							return navigate( 'error', undefined, true );
						}
						// Replaced, not pushed: the spec is confirmed and its only action taken, so
						// Back belongs to whatever sent the customer here.
						return navigate( 'processing', undefined, true );

					case 'processing': {
						const result = submittedStep.providedDependencies;
						if ( ProcessingResult.SUCCESS === result.processingResult && result.redirectTo ) {
							// The hand-off leaves Calypso for the built site, so it is a location
							// change rather than a step navigation.
							browserLocation.assign( result.redirectTo );
							return;
						}

						// The pending action reports a failed or timed-out build by throwing, and
						// the processing step has already stashed its message for the error step.
						// The other outcomes store nothing. The reason tags every outcome, failure included.
						return navigate(
							'error',
							{
								errorReason: getProcessingErrorReason(
									result.processingResult,
									'processing_no_redirect'
								),
							},
							true
						);
					}
				}
			},
		};
	},
};

export default aiSiteBuilderSpec;
