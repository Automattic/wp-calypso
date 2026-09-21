import { Step } from '@automattic/onboarding';
import { useSelect } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import React, { lazy, useEffect, useMemo } from 'react';
import Modal from 'react-modal';
import { createPath, generatePath, Navigate, useParams } from 'react-router';
import { Route, Routes } from 'react-router-dom';
import DocumentHead from 'calypso/components/data/document-head';
import Loading from 'calypso/components/loading';
import { STEPPER_INTERNAL_STORE } from 'calypso/landing/stepper/stores';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { getSite } from 'calypso/state/sites/selectors';
import { useFirstStep } from '../../hooks/use-first-step';
import { useSaveQueryParams } from '../../hooks/use-save-query-params';
import { useSiteData } from '../../hooks/use-site-data';
import useSyncRoute from '../../hooks/use-sync-route';
import { useStartStepperPerformanceTracking } from '../../utils/performance-tracking';
import { shouldUseStepContainerV2 } from '../helpers/should-use-step-container-v2';
import { StepRoute } from './components';
import { Boot } from './components/boot';
import { RedirectToStep } from './components/redirect-to-step';
import { useFlowAnalytics } from './hooks/use-flow-analytics';
import { useFlowNavigation } from './hooks/use-flow-navigation';
import { usePreloadSteps, lazyCache } from './hooks/use-preload-steps';
import { useSignUpStartTracking } from './hooks/use-sign-up-start-tracking';
import { useStepContainerV2Logo } from './hooks/use-step-container-v2-logo';
import { useStepNavigationWithTracking } from './hooks/use-step-navigation-with-tracking';
import { componentTypeOf, recordStepComponentType } from './step-mount-registry';
import { PRIVATE_STEPS } from './steps';
import { AssertConditionState, FlowV2, StepProps, type Flow, type StepperStep } from './types';
import type { StepperInternalSelect } from '@automattic/data-stores';
import './global.scss';

export function flowStepComponent( flowStep: StepperStep | undefined ) {
	if ( ! flowStep ) {
		return null;
	}

	let lazyComponent = lazyCache.get( flowStep.asyncComponent );
	if ( ! lazyComponent ) {
		lazyComponent = lazy(
			flowStep.asyncComponent as () => Promise< { default: React.ComponentType< StepProps > } >
		);
		lazyCache.set( flowStep.asyncComponent, lazyComponent );
	}
	recordStepComponentType( flowStep.slug, componentTypeOf( lazyComponent ) );
	return lazyComponent;
}

/**
 * This component accepts a single flow property. It does the following:
 *
 * 1. It renders a react-router route for every step in the flow.
 * 2. It gives every step the ability to navigate back and forth within the flow
 * 3. It's responsive to the dynamic changes in side the flow's hooks (useSteps and useStepsNavigation)
 * @param props
 * @param props.flow the flow you want to render
 * @param props.steps the steps of the flow.
 * @returns A React router switch will all the routes
 */
export const FlowRenderer: React.FC< {
	flow: Flow | FlowV2< any >;
	steps: readonly StepperStep[] | null;
} > = ( { flow, steps } ) => {
	// Configure app element that React Modal will aria-hide when modal is open
	Modal.setAppElement( '#wpcom' );
	const deprecatedFlowSteps = 'useSteps' in flow ? flow.useSteps() : null;
	const flowSteps = steps ?? deprecatedFlowSteps ?? [];

	const stepPaths = flowSteps.map( ( step ) => step.slug );
	const firstStepSlug = useFirstStep( stepPaths );
	const { navigate, params } = useFlowNavigation( flow );
	const currentStepRoute = ( params.step || '' ) as StepperStep[ 'slug' ];
	const isLoggedIn = useSelector( isUserLoggedIn );
	const { lang = null } = useParams();
	const isValidStep = params.step != null && stepPaths.includes( currentStepRoute );
	// Type as any, because we don't which flow is this.
	const stepsProps: any = 'useStepsProps' in flow ? flow.useStepsProps?.() : undefined;

	// Start tracking performance for this step.
	useStartStepperPerformanceTracking( params.flow || '', currentStepRoute );
	useFlowAnalytics(
		{ flow: params.flow, step: params.step, variant: flow.variantSlug },
		{ enabled: isValidStep }
	);

	const { __ } = useI18n();
	useSaveQueryParams();

	const { site, siteSlugOrId } = useSiteData();

	// Ensure that the selected site is fetched, if available. This is used for event tracking purposes.
	// See https://github.com/Automattic/wp-calypso/pull/82981.
	const selectedSite = useSelector( ( state ) => site && getSite( state, siteSlugOrId ) );

	// this pre-loads the next step in the flow.
	usePreloadSteps( siteSlugOrId, selectedSite, currentStepRoute, flowSteps, flow );

	const stepNavigation = useStepNavigationWithTracking( {
		flow,
		currentStepRoute,
		navigate,
	} );

	// Retrieve any extra step data from the stepper-internal store. This will be passed as a prop to the current step.
	const stepData = useSelect(
		( select ) => ( select( STEPPER_INTERNAL_STORE ) as StepperInternalSelect ).getStepData(),
		[]
	);

	flow.useSideEffect?.( currentStepRoute, navigate );

	// The `nextStep` is available only when logged-out users go to the step that requires auth
	// and are redirected to the user step.
	const postAuthStepSlug = stepData?.nextStep ?? '';
	const previousAuthStepSlug = stepData?.previousStep;

	// Memoised: the account step submits from an effect keyed on this object, so a new one on
	// every render would repeat the hand-off. The target rides along in the step data because
	// that navigate replaces it, and the user route can render once more before the router
	// leaves it; without a next step that render would send the run to the flow root, where a
	// flow such as onboarding clears its store as if the customer had just arrived.
	const userStepNavigation = useMemo(
		() => ( {
			submit() {
				navigate( postAuthStepSlug, { nextStep: postAuthStepSlug }, true );
			},
			...( previousAuthStepSlug && {
				goBack() {
					navigate( previousAuthStepSlug, { nextStep: postAuthStepSlug }, true );
				},
			} ),
		} ),
		[ navigate, postAuthStepSlug, previousAuthStepSlug ]
	);

	useSyncRoute();

	useEffect( () => {
		window.scrollTo( 0, 0 );
	}, [ currentStepRoute ] );

	const assertCondition = ( 'useAssertConditions' in flow &&
		flow.useAssertConditions?.( navigate ) ) ?? {
		state: AssertConditionState.SUCCESS,
	};

	const logo = useStepContainerV2Logo( flow.name, currentStepRoute );

	const stepContainerV2Context = useMemo( () => {
		return {
			flowName: flow.name,
			stepName: currentStepRoute,
			recordTracksEvent,
			logo,
		};
	}, [ flow.name, currentStepRoute, logo ] );

	const renderStep = ( step: StepperStep ) => {
		if ( assertCondition ) {
			switch ( assertCondition.state ) {
				case AssertConditionState.CHECKING:
					return shouldUseStepContainerV2( flow.variantSlug ?? flow.name ) ? (
						<Step.Loading />
					) : (
						<Loading className="wpcom-loading__boot" />
					);
				case AssertConditionState.FAILURE:
					console.error( assertCondition.message ); // eslint-disable-line no-console
					return null;
			}
		}

		const StepComponent = flowStepComponent( flowSteps.find( ( { slug } ) => slug === step.slug ) );

		if ( ! StepComponent ) {
			return null;
		}

		if ( step.slug === PRIVATE_STEPS.USER.slug && postAuthStepSlug ) {
			const flowSlug = flow.variantSlug ?? flow.name;
			const postAuthStepPath = createPath( {
				pathname: generatePath( '/setup/:flow/:step/:lang?', {
					flow: flowSlug,
					step: postAuthStepSlug,
					lang: lang === 'en' || isLoggedIn ? null : lang,
				} ),
				search: window.location.search,
				hash: window.location.hash,
			} );

			const signupUrl = generatePath( '/setup/:flow/:step/:lang?', {
				flow: flowSlug,
				step: 'user',
				lang: lang === 'en' || isLoggedIn ? null : lang,
			} );

			return (
				<StepComponent
					navigation={ userStepNavigation }
					flow={ flow.name }
					variantSlug={ flow.variantSlug }
					stepName="user"
					redirectTo={ postAuthStepPath }
					signupUrl={ signupUrl }
					{ ...stepsProps?.[ PRIVATE_STEPS.USER.slug ] }
				/>
			);
		}

		if ( step.slug === PRIVATE_STEPS.USER.slug ) {
			const postAuthStepPath = createPath( {
				pathname: generatePath( '/:flow/', {
					flow: flow.variantSlug ?? flow.name,
				} ),
				search: window.location.search,
				hash: window.location.hash,
			} );

			// In this case, the user step is not able to determine the next step after auth. This happens when users somehow land in /flow/user directly.
			// So we navigate to the landing page of the flow and let the flow decide what to do.
			// If you intend to land in /flow/user, please point your URL to the step itself and Stepper will automatically redirect to the user step if needed.
			return <Navigate to={ postAuthStepPath } replace />;
		}

		return (
			<StepComponent
				navigation={ stepNavigation }
				flow={ flow.name }
				variantSlug={ flow.variantSlug }
				stepName={ step.slug }
				data={ stepData }
				{ ...stepsProps?.[ step.slug ] }
			/>
		);
	};

	const getDocumentHeadTitle = () => {
		return flow.title ?? __( 'Create a site' );
	};

	useSignUpStartTracking( { flow } );

	const fallback = shouldUseStepContainerV2( flow.variantSlug ?? flow.name ) ? (
		<Step.Loading />
	) : (
		<Loading className="wpcom-loading__boot" />
	);

	return (
		<Step.StepContainerV2Provider value={ stepContainerV2Context }>
			<Boot fallback={ fallback }>
				<DocumentHead title={ getDocumentHeadTitle() } />

				<Routes>
					{ flowSteps.map( ( step ) => (
						<Route
							key={ step.slug }
							path={ `/${ flow.variantSlug ?? flow.name }/${ step.slug }/:lang?` }
							element={
								<StepRoute
									key={ step.slug }
									step={ step }
									flow={ flow }
									isResolving={
										assertCondition && assertCondition.state === AssertConditionState.CHECKING
									}
									renderStep={ renderStep }
									navigate={ navigate }
								/>
							}
						/>
					) ) }
					<Route
						path="/:flow/:lang?"
						element={
							<>
								{ fallback }
								<RedirectToStep
									slug={ flow.__experimentalUseBuiltinAuth ? firstStepSlug : stepPaths[ 0 ] }
								/>
							</>
						}
					/>
				</Routes>
			</Boot>
		</Step.StepContainerV2Provider>
	);
};
