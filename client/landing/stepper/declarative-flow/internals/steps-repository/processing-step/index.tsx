import {
	StepContainer,
	isNewSiteMigrationFlow,
	isUpdateDesignFlow,
	HUNDRED_YEAR_DOMAIN_FLOW,
	HUNDRED_YEAR_PLAN_FLOW,
	HUNDRED_YEAR_DOMAIN_TRANSFER,
	isAnyHostingFlow,
	isNewsletterFlow,
	isTransferringHostedSiteCreationFlow,
	Step,
} from '@automattic/onboarding';
import { CartActionResponseError } from '@automattic/shopping-cart';
import { useSelect, useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useState, useRef } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import Loading from 'calypso/components/loading';
import TransferWaitCard from 'calypso/components/transfer-wait/card';
import availableFlows from 'calypso/landing/stepper/declarative-flow/registered-flows';
import { useRecordSignupComplete } from 'calypso/landing/stepper/hooks/use-record-signup-complete';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { recordSignupProcessingScreen } from 'calypso/lib/analytics/signup';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useWaitHeartbeat } from 'calypso/lib/analytics/wait-heartbeat';
import { logToLogstash } from 'calypso/lib/logstash';
import getWccomFrom from 'calypso/state/selectors/get-wccom-from';
import useCaptureFlowException from '../../../../hooks/use-capture-flow-exception';
import { shouldUseStepContainerV2 } from '../../../helpers/should-use-step-container-v2';
import { describeStepMount } from '../../step-mount-registry';
import { ProcessingResult } from './constants';
import { useLoadingMessageIndex } from './hooks/use-loading-message-index';
import { useProcessingLoadingMessages } from './hooks/use-processing-loading-messages';
import HundredYearPlanFlowProcessingScreen from './hundred-year-plan-flow-processing-screen';
import TailoredFlowPreCheckoutScreen from './tailored-flow-precheckout-screen';
import type { ProcessingLoadingMessage } from './hooks/types';
import type { Step as StepType } from '../../types';
import type { OnboardSelect } from '@automattic/data-stores';
import type { SiteIntent } from '@automattic/data-stores/src/onboard';
import './style.scss';

/**
 * Cart error codes that answer the user's own choice of domain, so they are not a fault in
 * Calypso. The WordPress.com cart validator returns these when the chosen domain is taken,
 * cannot be sold, or is not open for registration.
 */
const EXPECTED_CART_ERROR_CODES = [
	'domain-not-available',
	'domain-restricted',
	'not_allowed_to_register',
];

const LOG_REQUEST_TIME_LIMIT_MS = 1000;

/**
 * Resolves when the log request settles or the time limit passes, whichever comes first, and
 * never rejects. A slow or failed log request must not keep the user on the processing screen.
 */
function waitForLogRequest( request: Promise< void > ): Promise< void > {
	let timeoutId: ReturnType< typeof setTimeout > | undefined;
	const timeLimit = new Promise< void >( ( resolve ) => {
		timeoutId = setTimeout( resolve, LOG_REQUEST_TIME_LIMIT_MS );
	} );
	const settled = request.catch( () => {} );

	return Promise.race( [ settled, timeLimit ] ).finally( () => clearTimeout( timeoutId ) );
}

/**
 * Mounted only for transfer flows, so the site request behind `useSiteData` stays out of every
 * other flow's processing screen. The slug is what lets a stalled wait offer a way to the site.
 */
function SiteTransferWait( {
	transferStatus,
	startedAt,
	hasTimedOut,
}: {
	transferStatus: string | null;
	startedAt: number | null;
	hasTimedOut: boolean;
} ) {
	const { siteSlug } = useSiteData();

	return (
		<TransferWaitCard
			transferStatus={ transferStatus }
			startedAt={ startedAt }
			hasTimedOut={ hasTimedOut }
			isPluginInstall={ false }
			siteSlug={ siteSlug }
		/>
	);
}

const ProcessingStep: StepType< {
	submits:
		| {
				processingResult: ProcessingResult.FAILURE;
				// The cart refused an item. Running the action again asks for it again, so it would
				// be refused again.
				isCartRejection: boolean;
		  }
		| {
				processingResult: ProcessingResult.NO_ACTION;
		  }
		| ( {
				// The processing step is impossible to type precisely because it submits whatever the pendingAction resolves to.
				// But the most common outcome is the site-creation return value. This is technically incorrect, but it's practical.
				// We should find a way to type the processing step more precisely in the future.
				processingResult: ProcessingResult.SUCCESS;
				siteCreated?: boolean;
				siteId?: number;
				siteSlug?: string;
				goToCheckout?: boolean;
				goToHome?: boolean;
				skipMigration?: undefined;
				path?: string;
				intent?: SiteIntent;
				previousStep?: string;
				nextStep?: string;
				redirectTo?: string;
				// The processing step is impossible to type precisely because it submits whatever the pendingAction resolves to.
		  } & Record< string, unknown > );
	accepts: {
		title?: string;
		subtitle?: string;
		loadingMessages?: ProcessingLoadingMessage[];
		// For a run whose signup completion was already recorded before it reached this step.
		skipSignupComplete?: boolean;
	};
} > = function ( props ) {
	const { submit } = props.navigation;
	const { flow } = props;

	const { __ } = useI18n();
	const defaultLoadingMessages = useProcessingLoadingMessages( flow );
	const loadingMessages: ProcessingLoadingMessage[] =
		props.loadingMessages && props.loadingMessages.length > 0
			? props.loadingMessages
			: defaultLoadingMessages;

	const [ hasActionSuccessfullyRun, setHasActionSuccessfullyRun ] = useState( false );
	const [ hasEmptyActionRun, setHasEmptyActionRun ] = useState( false );
	const [ destinationState, setDestinationState ] = useState<
		{ siteCreated?: boolean } | undefined
	>( {} );
	const safeMessageIndex = useLoadingMessageIndex( loadingMessages );

	/**
	 * There is a long-term bug here that the `submit` function will be called multiple times if we
	 * call `resetOnboardStoreWithSkipFlags` after the submit function (e.g.: exitFlow) to reset states
	 * that are listed as the dependencies of the `recordSignupComplete`, e.g.: goals, selectedDesign, etc.
	 *
	 * Here is a possible flow:
	 * 1. The Design Picker step submits, sets a pending action, and goes to this step
	 * 2. Run the pending action, and then submit first
	 * 3. The `submit` may trigger the `exitFlow` function that is defined by each flow
	 * 4. The `exitFlow` function may set another pending action, and call `resetOnboardStoreWithSkipFlags` function
	 * 5. The effect to call the `submit` runs again since the `recordSignupComplete` function changes
	 *
	 * It's also a reason why we have a hacky to set a pending action to return a Promise that is never resolved.
	 *
	 * To resolve this issue, we define a flag to avoid calling the submit function multiple times.
	 *
	 * Another way is to remove the recordSignupComplete function from the dependencies of the effect that
	 * is called when the hasActionSuccessfullyRun flag turns on. But it seems to be better to use an explicit
	 * flag to avoid the issue and describe it here.
	 */
	const isSubmittedRef = useRef( false );

	const recordSignupComplete = useRecordSignupComplete( flow );

	const action = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getPendingAction(),
		[]
	);
	const progress = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getProgress(),
		[]
	);
	const progressTitle = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getProgressTitle(),
		[]
	);
	const transferStatus = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getTransferStatus(),
		[]
	);
	const transferStartedAt = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getTransferStartedAt(),
		[]
	);
	const transferTimedOut = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getTransferTimedOut(),
		[]
	);

	// How the wait ended is known only inside the callback that ends it, and that callback submits —
	// navigating away in the same tick, with no render in between to carry the outcome. Mutating the
	// object the heartbeat is already holding is what gets it onto the closing event.
	// Read once per mount, so a second mount of this step reports its own arrival, not the first's.
	const waitProperties = useRef< Record< string, unknown > >( {
		flow,
		previous_step: props.data?.previousStep ?? null,
		outcome: null,
		...describeStepMount( props.stepName ),
	} ).current;
	waitProperties.flow = flow;
	waitProperties.previous_step = props.data?.previousStep ?? null;

	// Only a step with something to wait on is a wait. A flow that reaches here with no pending
	// action resolves in the same tick, and beating for it would bury the real waits in noise.
	useWaitHeartbeat( {
		surface: 'stepper_processing',
		enabled: typeof action === 'function' && ! hasActionSuccessfullyRun,
		properties: waitProperties,
	} );

	const getCurrentMessage = () => {
		return props.title || progressTitle || loadingMessages[ safeMessageIndex ]?.title;
	};

	const captureFlowException = useCaptureFlowException( props.flow, 'ProcessingStep' );

	const { setSiteSetupError, clearSiteSetupError } = useDispatch( SITE_STORE );

	useEffect( () => {
		clearSiteSetupError();

		( async () => {
			if ( typeof action === 'function' ) {
				try {
					const destination = await action();
					// Don't call submit() directly; instead, turn on a flag that signals we should call submit() next.
					// This allows us to call the newest submit() created. Otherwise, we would be calling a submit()
					// that is frozen from before we called action().
					// We can now get the most up to date values from hooks inside the flow creating submit(),
					// including the values that were updated during the action() running.
					waitProperties.outcome = 'success';
					setDestinationState( destination );
					setHasActionSuccessfullyRun( true );
				} catch ( e: any ) {
					waitProperties.outcome = 'failure';
					// eslint-disable-next-line no-console
					console.error( 'ProcessingStep failed:', e );
					const isCartRejection = e instanceof CartActionResponseError;
					if ( isCartRejection ) {
						// The cart endpoint answered the request and refused it. Every rejection is
						// logged here, with its code, because some flows do not go to the error step
						// after a failure, and the error step writes the only other record. Some of
						// those flows leave the page as soon as the step submits, which would cancel
						// the log request, so the step waits for it before it submits.
						await waitForLogRequest(
							logToLogstash( {
								feature: 'calypso_client',
								message: 'Cart rejection in Stepper processing step',
								extra: { error: e.code, message: e.message, flow },
								properties: { flow, error: e.code },
							} )
						);
					}
					// A rejection with an expected code answers the user's choice, so it stays out of
					// Sentry. Any other code can come from a bad cart item that Calypso sent, so it
					// goes to Sentry with its stack and release.
					if ( ! isCartRejection || ! EXPECTED_CART_ERROR_CODES.includes( e.code ) ) {
						captureFlowException( e );
					}
					setSiteSetupError( e.error || e.code, e.message );
					submit?.( {
						processingResult: ProcessingResult.FAILURE,
						isCartRejection,
					} );
				}
			} else {
				setHasEmptyActionRun( true );
			}
		} )();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ action ] );

	// As for hasActionSuccessfullyRun, in this case we submit the no action result.
	useEffect( () => {
		if ( hasEmptyActionRun && ! isSubmittedRef.current ) {
			// Let's ensure the submit function is called only once,
			// but only for the onboarding flow to mitigate risks.
			isSubmittedRef.current = flow === 'site-setup' ? true : false;
			submit?.( {
				processingResult: ProcessingResult.NO_ACTION,
			} );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ hasEmptyActionRun ] );

	// When the hasActionSuccessfullyRun flag turns on, run submit() and fire the sign-up completion event.
	useEffect( () => {
		if ( hasActionSuccessfullyRun && ! isSubmittedRef.current ) {
			// We should only trigger signup completion for signup flows, so check if we have one.

			if ( availableFlows[ flow ] && ! isNewSiteMigrationFlow( flow ) ) {
				availableFlows[ flow ]().then( ( flowExport ) => {
					if ( flowExport.default.isSignupFlow && ! props.skipSignupComplete ) {
						recordSignupComplete( { ...destinationState } );
					}
				} );
			}

			if ( isNewSiteMigrationFlow( flow ) ) {
				submit?.( {
					...destinationState,
					...props.data,
					processingResult: ProcessingResult.SUCCESS,
				} );
				return;
			}

			const { previousStep = '' } = props.data || {};

			recordSignupProcessingScreen( flow, previousStep, {
				is_in_hosting_flow: isAnyHostingFlow( flow ),
				wccom_from: getWccomFrom( destinationState ),
			} );

			// Let's ensure the submit function is called only once,
			// but only for the onboarding flow to mitigate risks.
			isSubmittedRef.current = flow === 'site-setup' ? true : false;

			// Default processing handler.
			submit?.( {
				...destinationState,
				processingResult: ProcessingResult.SUCCESS,
			} );
		}
		// A change in submit() doesn't cause this effect to rerun.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ hasActionSuccessfullyRun, recordSignupComplete, flow ] );

	const getSubtitle = () => {
		return props.subtitle || loadingMessages[ safeMessageIndex ]?.subtitle;
	};

	const flowName = props.flow || '';

	// Return tailored processing screens for flows that need them
	if ( isNewsletterFlow( flowName ) || isUpdateDesignFlow( flowName ) ) {
		return <TailoredFlowPreCheckoutScreen flowName={ flowName } />;
	}

	if (
		[ HUNDRED_YEAR_PLAN_FLOW, HUNDRED_YEAR_DOMAIN_FLOW ].includes( flowName ) ||
		props.variantSlug === HUNDRED_YEAR_DOMAIN_TRANSFER
	) {
		return <HundredYearPlanFlowProcessingScreen />;
	}

	if ( shouldUseStepContainerV2( flow ) ) {
		return (
			<>
				<DocumentHead title={ __( 'Processing' ) } />
				{ isTransferringHostedSiteCreationFlow( flow ) ? (
					<SiteTransferWait
						transferStatus={ transferStatus }
						startedAt={ transferStartedAt }
						hasTimedOut={ transferTimedOut }
					/>
				) : (
					<Step.Loading title={ getCurrentMessage() } progress={ progress } delay={ 1000 } />
				) }
			</>
		);
	}

	return (
		<>
			<DocumentHead title={ __( 'Processing' ) } />
			<StepContainer
				shouldHideNavButtons
				hideFormattedHeader
				stepName="processing-step"
				stepContent={
					<Loading title={ getCurrentMessage() } subtitle={ getSubtitle() } progress={ progress } />
				}
				recordTracksEvent={ recordTracksEvent }
			/>
		</>
	);
};

export default ProcessingStep;
