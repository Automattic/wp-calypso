import { browserLocation } from '@automattic/calypso-url';
import { useSelect } from '@wordpress/data';
import clsx from 'clsx';
import { useEffect, useState, type JSX } from 'react';
import { useHref, useLocation } from 'react-router';
import { useLoginUrlForFlow } from 'calypso/landing/stepper/hooks/use-login-url-for-flow';
import { STEPPER_INTERNAL_STORE } from 'calypso/landing/stepper/stores';
import { NavigationComplete, trackNavigationStart } from 'calypso/landing/stepper/utils/bilmur-spa';
import kebabCase from 'calypso/landing/stepper/utils/kebabCase';
import { StepperPerformanceTrackerStop } from 'calypso/landing/stepper/utils/performance-tracking';
import SignupHeader from 'calypso/signup/signup-header';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { recordStepperPageView } from '../../analytics/record-page-view';
import { recordStepRouteMount } from '../../step-mount-registry';
import { PRIVATE_STEPS } from '../../steps';
import { useStepRouteTracking } from './hooks/use-step-route-tracking';
import type { Flow, FlowV2, Navigate, StepperStep } from '../../types';
import type { StepperInternalSelect } from '@automattic/data-stores';

type StepRouteProps = {
	step: StepperStep;
	flow: Flow | FlowV2< any >;
	isResolving?: boolean;
	renderStep: ( step: StepperStep ) => JSX.Element | null;
	navigate: Navigate;
};

// TODO: Check we can move RenderStep function to here and remove the renderStep prop
const StepRoute = ( { step, flow, isResolving = false, renderStep, navigate }: StepRouteProps ) => {
	// In render rather than an effect: a child's effects run before this component's, and the step
	// reads this during its own first render.
	useState( () => recordStepRouteMount( step.slug ) );
	const { pathname, search } = useLocation();
	const basePath = useHref( '/' ).replace( /\/$/, '' );
	const path = `${ basePath }${ pathname }`;
	const routeName = `${ basePath }/${ flow.variantSlug ?? flow.name }/${ step.slug }`;
	const route = `${ routeName }/:lang?`;
	trackNavigationStart( routeName, path, search );
	const userIsLoggedIn = useSelector( isUserLoggedIn );
	const stepContent = renderStep( step );
	const stepData = useSelect(
		( select ) => ( select( STEPPER_INTERNAL_STORE ) as StepperInternalSelect ).getStepData(),
		[]
	);

	const loginUrl = useLoginUrlForFlow( { flow } );
	const shouldAuthUser = step.requiresLoggedInUser && ! userIsLoggedIn;
	const shouldSkipRender = shouldAuthUser || ! stepContent;

	const useBuiltItInAuth = flow.__experimentalUseBuiltinAuth;

	useStepRouteTracking( {
		flow,
		stepSlug: step.slug,
		skipStepRender: shouldSkipRender,
	} );

	useEffect( () => {
		if ( isResolving || shouldSkipRender || path !== window.location.pathname ) {
			return;
		}
		recordStepperPageView( { path, route } );
	}, [ path, route, isResolving, shouldSkipRender ] );

	useEffect( () => {
		if ( shouldAuthUser && ! useBuiltItInAuth ) {
			browserLocation.assign( loginUrl );
		}
	}, [ loginUrl, shouldAuthUser, useBuiltItInAuth ] );

	if ( useBuiltItInAuth && shouldAuthUser && ! userIsLoggedIn ) {
		// If the current step requires the auth, it should become a next step after the auth.
		const extraData = {
			previousStep: stepData?.previousStep,
			nextStep: step.slug,
		};

		navigate( PRIVATE_STEPS.USER.slug, extraData, true );
		return null;
	}

	if ( shouldSkipRender ) {
		return null;
	}

	return (
		<div
			className={ clsx(
				'step-route',
				flow.name,
				flow.variantSlug,
				flow.classnames,
				kebabCase( step.slug )
			) }
		>
			{ stepContent && (
				<>
					<SignupHeader pageTitle={ flow.title } />
					{ stepContent }
					<StepperPerformanceTrackerStop flow={ flow.name } step={ step.slug } />
					{ ! isResolving && <NavigationComplete pathname={ path } /> }
				</>
			) }
		</div>
	);
};

export default StepRoute;
