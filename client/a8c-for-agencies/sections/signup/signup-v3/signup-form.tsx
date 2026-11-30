/**
 * The three signup-v3 steps:
 *   1. About you (the person signing up)
 *   2. Your agency
 *   3. Your goals, ranked
 * Finishing submits through signup-v2's `useSubmitSignup`: logged-out visitors
 * go through WordPress.com login first, logged-in ones create the agency
 * straight away.
 */
import { useTranslate } from 'i18n-calypso';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import A4ALogo from 'calypso/a8c-for-agencies/components/a4a-logo';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import useAcquisitionProps from '../hooks/use-acquisition-props';
import useSubmitSignup from '../signup-v2/components/multi-step-form/hooks/use-submit-signup';
import InternalFlagsPanel, { canSeeInternalFlags } from './components/internal-flags';
import StepProgress from './components/step-progress';
import useSignupContext from './hooks/use-signup-context';
import { getChallengeOptions } from './lib/options';
import { EMPTY_SIGNUP_DATA, SignupData, toSignupPayload } from './lib/signup-data';
import AboutAgencyStep from './steps/about-agency-step';
import AboutYouStep from './steps/about-you-step';
import ChoiceStep, { ChoiceStepAnswer } from './steps/choice-step';
import type { InternalFlags } from './hooks/use-duplicate-agency-check';

const STEP_ABOUT_YOU = 1;
const STEP_ABOUT_AGENCY = 2;
const STEP_CHALLENGES = 3;

// Sent as `initial_source` with the new agency.
const SOURCE_NAME = 'Signup V3 Flow';

// The `step` property of the view event, per step.
const STEP_VIEWS: Record< number, string > = {
	[ STEP_ABOUT_YOU ]: 'about_you',
	[ STEP_ABOUT_AGENCY ]: 'about_agency',
	[ STEP_CHALLENGES ]: 'goals',
};

export default function SignupForm() {
	const translate = useTranslate();
	const [ currentStep, setCurrentStep ] = useState( STEP_ABOUT_YOU );
	const dispatch = useDispatch();
	const acquisitionProps = useAcquisitionProps();
	const submitSignup = useSubmitSignup();
	const [ data, setData ] = useState< SignupData >( EMPTY_SIGNUP_DATA );
	const [ isSubmitting, setIsSubmitting ] = useState( false );
	// Automattician-only choices from the agency step.
	const internalFlags = useRef< InternalFlags >( {} );
	const signupContext = useSignupContext();
	const [ skipHubspot, setSkipHubspot ] = useState( true );
	// The step on screen, for answers that arrive after an async check: going
	// back from the step header while the agency step is still checking the
	// URL must not jump ahead when the check ends.
	const stepRef = useRef( currentStep );
	stepRef.current = currentStep;

	useEffect( () => {
		dispatch(
			recordTracksEvent( 'calypso_a4a_agency_signup_form_view', {
				step: STEP_VIEWS[ currentStep ],
				flow: 'v3',
				...acquisitionProps,
			} )
		);
		// Only on step changes.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ currentStep ] );

	const stepLabels = [
		translate( 'About you' ),
		translate( 'Your agency' ),
		translate( 'Your goals' ),
	];

	// The card animates to each step's height (transition in style.scss). It
	// clips its content only while resizing, so dropdowns can spill out.
	const cardRef = useRef< HTMLDivElement >( null );
	const bodyRef = useRef< HTMLDivElement >( null );
	useLayoutEffect( () => {
		const card = cardRef.current;
		const body = bodyRef.current;
		if ( ! card || ! body ) {
			return;
		}
		const fit = () => {
			const style = getComputedStyle( card );
			const height =
				body.offsetHeight + parseFloat( style.paddingTop ) + parseFloat( style.paddingBottom );
			// Without a transition (reduced motion) there's no transitionend to
			// clear the class, so it's only added when the height animates.
			const animates = parseFloat( style.transitionDuration ) > 0;
			if ( animates && card.style.height && card.style.height !== `${ height }px` ) {
				card.classList.add( 'is-resizing' );
			}
			card.style.height = `${ height }px`;
		};
		const done = ( event: TransitionEvent ) => {
			if ( event.target === card && event.propertyName === 'height' ) {
				card.classList.remove( 'is-resizing' );
			}
		};
		fit();
		const observer = new ResizeObserver( fit );
		observer.observe( body );
		card.addEventListener( 'transitionend', done );
		return () => {
			observer.disconnect();
			card.removeEventListener( 'transitionend', done );
		};
	}, [] );

	const goTo = ( patch: Partial< SignupData >, step: number ) => {
		setData( ( prev ) => ( { ...prev, ...patch } ) );
		setCurrentStep( step );
	};

	// The current step's unsaved answers, so jumping back keeps them.
	const agencyDraft = useRef< ( () => Partial< SignupData > ) | null >( null );
	const goalsDraft = useRef< ( () => ChoiceStepAnswer ) | null >( null );

	const goBackTo = ( step: number ) => {
		if ( currentStep === STEP_ABOUT_AGENCY && agencyDraft.current ) {
			goTo( agencyDraft.current(), step );
		} else if ( currentStep === STEP_CHALLENGES && goalsDraft.current ) {
			const { value, otherText } = goalsDraft.current();
			goTo( { challenges: value, challengesOther: otherText }, step );
		} else {
			setCurrentStep( step );
		}
	};

	const finish = ( { value: challenges, otherText: challengesOther }: ChoiceStepAnswer ) => {
		const answers = { ...data, challenges, challengesOther };
		setData( answers );
		setIsSubmitting( true );
		const { bypassDuplicateCheck } = internalFlags.current;
		submitSignup( {
			...toSignupPayload( answers, SOURCE_NAME ),
			...( canSeeInternalFlags( signupContext ) ? { skip_hubspot: skipHubspot } : {} ),
			...( bypassDuplicateCheck ? { bypass_duplicate_check: true } : {} ),
		} );
	};

	const renderStep = () => {
		switch ( currentStep ) {
			case STEP_ABOUT_YOU:
				return (
					<AboutYouStep
						initialData={ data }
						onContinue={ ( details ) => goTo( details, STEP_ABOUT_AGENCY ) }
					/>
				);
			case STEP_ABOUT_AGENCY:
				return (
					<AboutAgencyStep
						initialData={ data }
						draftRef={ agencyDraft }
						signupContext={ signupContext }
						onContinue={ ( details, flags ) => {
							if ( stepRef.current !== STEP_ABOUT_AGENCY ) {
								return;
							}
							internalFlags.current = flags;
							goTo( details, STEP_CHALLENGES );
						} }
					/>
				);
			case STEP_CHALLENGES:
				return (
					<ChoiceStep
						key="challenges"
						title={ translate( 'What are your goals?' ) }
						description={ translate(
							'Pick them in order of priority, and we’ll tailor your dashboard.'
						) }
						options={ getChallengeOptions() }
						initialValue={ data.challenges }
						initialOtherText={ data.challengesOther }
						otherPlaceholder={ translate( 'What else can we help your agency with?' ) }
						ctaLabel={ translate( 'Finish sign up' ) }
						beforeFooter={
							<InternalFlagsPanel
								signupContext={ signupContext }
								skipHubspot={ skipHubspot }
								onSkipHubspotChange={ setSkipHubspot }
							/>
						}
						footerNote={ translate(
							'Next, we’ll link your WordPress.com account to your agency dashboard. If you don’t have an account, you can create one on the next screen.'
						) }
						draftRef={ goalsDraft }
						ranked
						required
						onContinue={ finish }
						isBusy={ isSubmitting }
					/>
				);
			default:
				return null;
		}
	};

	return (
		<div ref={ cardRef } className="a4a-signup-v3-form">
			<div ref={ bodyRef }>
				<A4ALogo fullA4AV2 size={ 27 } className="a4a-signup-v3-logo a4a-signup-v3-form-logo" />
				<StepProgress labels={ stepLabels } currentStep={ currentStep } onSelect={ goBackTo } />
				{ renderStep() }
			</div>
		</div>
	);
}
