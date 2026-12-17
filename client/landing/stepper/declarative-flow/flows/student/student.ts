import { browserLocation } from '@automattic/calypso-url';
import { getLanguageSlugs, localizeUrl } from '@automattic/i18n-utils';
import { clearStepPersistedState, STUDENT_FLOW } from '@automattic/onboarding';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { useEffect, useRef } from 'react';
import {
	clearSignupCompleteFlowName,
	clearSignupCompleteSiteID,
	clearSignupCompleteSlug,
	clearSignupDestinationCookie,
} from 'calypso/signup/storageUtils';
import { useDispatch as useReduxDispatch } from 'calypso/state';
import { setDocumentHeadTitle } from 'calypso/state/document-head/actions';
import { setSelectedSiteId } from 'calypso/state/ui/actions';
import { useFlowLocale } from '../../../hooks/use-flow-locale';
import { ONBOARD_STORE, USER_STORE } from '../../../stores';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import { STEPS } from '../../internals/steps';
import education, { STUDENT_PLAN_SLUG } from '../education/education';
import type { FlowV2, SubmitHandler } from '../../internals/types';
import type { OnboardActions, OnboardSelect, UserSelect } from '@automattic/data-stores';

function initialize() {
	const steps = [
		STEPS.STUDENT_PLAN_ELIGIBILITY,
		STEPS.NEW_OR_EXISTING_SITE,
		STEPS.EDUCATION_SITE_PICKER,
		STEPS.DOMAIN_SEARCH,
		STEPS.USE_MY_DOMAIN,
		STEPS.SITE_CREATION_STEP,
		STEPS.PROCESSING,
		STEPS.ERROR,
	];

	return stepsWithRequiredLogin( steps );
}

/**
 * The self-serve Student plan flow. It differs from the education flow only in its first
 * step: the account email decides eligibility instead of an invitation code. The plan is
 * charged at its regular price; the free first year stays with invitation codes.
 */
const student: FlowV2< typeof initialize > = {
	name: STUDENT_FLOW,
	__experimentalUseBuiltinAuth: true,
	isSignupFlow: true,
	initialize,
	useStepsProps: education.useStepsProps,
	useStepNavigation( currentStepSlug, navigate ) {
		const { setPlanCartItem } = useDispatch( ONBOARD_STORE ) as OnboardActions;
		const locale = useFlowLocale();
		const hasSite = !! useSelect(
			( select ) => ( select( USER_STORE ) as UserSelect ).getCurrentUser()?.site_count,
			[]
		);
		// The education flow reads the flow name from `this`, so its redirects stay in this flow.
		const { submit: submitEducationStep } = education.useStepNavigation.call(
			this,
			currentStepSlug as Parameters< typeof education.useStepNavigation >[ 0 ],
			navigate as Parameters< typeof education.useStepNavigation >[ 1 ]
		);

		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			if ( submittedStep.slug === STEPS.STUDENT_PLAN_ELIGIBILITY.slug ) {
				if ( ! submittedStep.providedDependencies?.eligible ) {
					throw new Error( 'Student plan eligibility must be confirmed before continuing' );
				}

				setPlanCartItem( { product_slug: STUDENT_PLAN_SLUG } );
				// Replace the history entry: going back to the eligibility step would send an
				// eligible account straight forward again. A student with sites can put the plan
				// on one of their free sites instead.
				return navigate(
					hasSite ? STEPS.NEW_OR_EXISTING_SITE.slug : STEPS.DOMAIN_SEARCH.slug,
					undefined,
					true
				);
			}

			return submitEducationStep?.(
				submittedStep as Parameters< NonNullable< typeof submitEducationStep > >[ 0 ]
			);
		};

		// Back can't rely on the browser history here: after checkout it ends in checkout, and the
		// eligibility step before the choice sends an eligible account straight forward again.
		// So the picker goes back to the choice, and the choice leaves the flow for the education
		// page students come from.
		const backDestinations: Partial< Record< string, () => void > > = {
			[ STEPS.EDUCATION_SITE_PICKER.slug ]: () => navigate( STEPS.NEW_OR_EXISTING_SITE.slug ),
			[ STEPS.NEW_OR_EXISTING_SITE.slug ]: () =>
				browserLocation.assign( localizeUrl( 'https://wordpress.com/education/', locale ) ),
		};
		const goBack = currentStepSlug ? backDestinations[ currentStepSlug ] : undefined;

		return { submit, goBack };
	},
	useSideEffect( currentStepSlug, navigate ) {
		const reduxDispatch = useReduxDispatch();
		const { resetOnboardStore } = useDispatch( ONBOARD_STORE ) as OnboardActions;
		const planCartItem = useSelect(
			( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getPlanCartItem(),
			[]
		);

		// Reset only at the flow root, not in `initialize`, which also runs on a mid-flow refresh.
		// The route match is `/:flow/:step?/:lang?`, so `/setup/student/es` arrives with the
		// locale in place of a step.
		useEffect( () => {
			if ( ! currentStepSlug || getLanguageSlugs().includes( currentStepSlug ) ) {
				resetOnboardStore();
				reduxDispatch( setSelectedSiteId( null ) );
				clearStepPersistedState( STUDENT_FLOW );
				clearSignupDestinationCookie();
				clearSignupCompleteFlowName();
				clearSignupCompleteSlug();
				clearSignupCompleteSiteID();
			}
		}, [ currentStepSlug, reduxDispatch, resetOnboardStore ] );

		// The eligibility screens set the tab title with `DocumentHead`, which keeps it after
		// unmounting, and the domain step that follows sets none. Put back Stepper's default
		// flow title, translated now rather than read back from the store.
		const previousStepSlug = useRef( currentStepSlug );
		useEffect( () => {
			const eligibilitySlug = STEPS.STUDENT_PLAN_ELIGIBILITY.slug;
			if ( previousStepSlug.current === eligibilitySlug && currentStepSlug !== eligibilitySlug ) {
				reduxDispatch( setDocumentHeadTitle( __( 'Create a site' ) ) );
			}
			previousStepSlug.current = currentStepSlug;
		}, [ currentStepSlug, reduxDispatch ] );

		// No Student plan in the cart on a later step means the user deep-linked past the
		// eligibility check, so send them back to it.
		useEffect( () => {
			const stepsRequiringEligibility: string[] = [
				STEPS.NEW_OR_EXISTING_SITE.slug,
				STEPS.EDUCATION_SITE_PICKER.slug,
				STEPS.DOMAIN_SEARCH.slug,
				STEPS.USE_MY_DOMAIN.slug,
				STEPS.SITE_CREATION_STEP.slug,
				STEPS.PROCESSING.slug,
				STEPS.ERROR.slug,
			];

			if (
				currentStepSlug &&
				stepsRequiringEligibility.includes( currentStepSlug ) &&
				planCartItem?.product_slug !== STUDENT_PLAN_SLUG
			) {
				navigate( STEPS.STUDENT_PLAN_ELIGIBILITY.slug );
			}
		}, [ currentStepSlug, planCartItem, navigate ] );
	},
};

export default student;
