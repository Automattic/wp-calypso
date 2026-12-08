/**
 * The four signup-v3 steps:
 *   1. About you (the person signing up)
 *   2. Your agency
 *   3. Your services (what the agency does)
 *   4. Your goals, ranked
 * Finishing submits through signup-v2's `useSubmitSignup`: logged-out visitors
 * go through WordPress.com login first, logged-in ones create the agency
 * straight away.
 */
import { Button, ExternalLink } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import useAcquisitionProps from '../hooks/use-acquisition-props';
import useSubmitSignup from '../signup-v2/components/multi-step-form/hooks/use-submit-signup';
import InternalFlagsPanel, { canSeeInternalFlags } from './components/internal-flags';
import StepProgress from './components/step-progress';
import useSignupContext from './hooks/use-signup-context';
import { MAX_GOALS, getChallengeOptions } from './lib/options';
import { EMPTY_SIGNUP_DATA, SignupData, toSignupPayload } from './lib/signup-data';
import AboutAgencyStep from './steps/about-agency-step';
import AboutYouStep from './steps/about-you-step';
import ChoiceStep, { ChoiceStepAnswer } from './steps/choice-step';
import ServicesStep from './steps/services-step';
import type { InternalFlags } from './hooks/use-duplicate-agency-check';

const STEP_ABOUT_YOU = 1;
const STEP_ABOUT_AGENCY = 2;
const STEP_SERVICES = 3;
const STEP_CHALLENGES = 4;

// Space between a step's last field and the Continue footer.
const FOOTER_GAP = 32;

// Sent as `initial_source` with the new agency.
const SOURCE_NAME = 'Signup V3 Flow';

// The `step` property of the view event, per step.
const STEP_VIEWS: Record< number, string > = {
	[ STEP_ABOUT_YOU ]: 'about_you',
	[ STEP_ABOUT_AGENCY ]: 'about_agency',
	[ STEP_SERVICES ]: 'services',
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
	// The one Continue button, shared by every step (see use-step-action).
	const submitRef = useRef< ( () => void ) | null >( null );
	const [ stepBusy, setStepBusy ] = useState( false );
	const onBusyChange = useCallback( ( busy: boolean ) => setStepBusy( busy ), [] );
	const stepAction = { submitRef, onBusyChange };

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
		translate( 'Your services' ),
		translate( 'Your goals' ),
	];

	// The card animates to each step's height (transition in style.scss). It
	// clips its content only while resizing, so dropdowns can spill out.
	// The Continue footer is pinned to the card's bottom edge, so it moves with
	// the card as the height animates; the body keeps room for it.
	const cardRef = useRef< HTMLDivElement >( null );
	const bodyRef = useRef< HTMLDivElement >( null );
	const footerRef = useRef< HTMLDivElement >( null );
	useLayoutEffect( () => {
		const card = cardRef.current;
		const body = bodyRef.current;
		const footer = footerRef.current;
		if ( ! card || ! body || ! footer ) {
			return;
		}
		const fit = () => {
			body.style.paddingBottom = `${ footer.offsetHeight + FOOTER_GAP }px`;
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
		observer.observe( footer );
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
	const servicesDraft = useRef< ( () => Partial< SignupData > ) | null >( null );
	const goalsDraft = useRef< ( () => ChoiceStepAnswer ) | null >( null );

	const goBackTo = ( step: number ) => {
		if ( currentStep === STEP_ABOUT_AGENCY && agencyDraft.current ) {
			goTo( agencyDraft.current(), step );
		} else if ( currentStep === STEP_SERVICES && servicesDraft.current ) {
			goTo( servicesDraft.current(), step );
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
						{ ...stepAction }
						initialData={ data }
						onContinue={ ( details ) => goTo( details, STEP_ABOUT_AGENCY ) }
					/>
				);
			case STEP_ABOUT_AGENCY:
				return (
					<AboutAgencyStep
						{ ...stepAction }
						initialData={ data }
						draftRef={ agencyDraft }
						signupContext={ signupContext }
						onContinue={ ( details, flags ) => {
							if ( stepRef.current !== STEP_ABOUT_AGENCY ) {
								return;
							}
							internalFlags.current = flags;
							goTo( details, STEP_SERVICES );
						} }
					/>
				);
			case STEP_SERVICES:
				return (
					<ServicesStep
						{ ...stepAction }
						initialData={ data }
						draftRef={ servicesDraft }
						onContinue={ ( details ) => goTo( details, STEP_CHALLENGES ) }
					/>
				);
			case STEP_CHALLENGES:
				return (
					<ChoiceStep
						{ ...stepAction }
						key="challenges"
						title={ translate( 'What are your goals?' ) }
						description={ translate( 'Pick up to three and we’ll tailor your dashboard.' ) }
						options={ getChallengeOptions() }
						initialValue={ data.challenges }
						initialOtherText={ data.challengesOther }
						otherPlaceholder={ translate( 'What else can we help your agency with?' ) }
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
						max={ MAX_GOALS }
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
				<StepProgress labels={ stepLabels } currentStep={ currentStep } onSelect={ goBackTo } />
				{ renderStep() }
			</div>
			<div ref={ footerRef } className="a4a-signup-v3-actions">
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ () => submitRef.current?.() }
					isBusy={ stepBusy }
					// The last step stays clickable while busy, as in signup-v2: a failed
					// submit only shows a notice, so clicking again has to retry.
					disabled={ stepBusy && currentStep !== STEP_CHALLENGES }
				>
					{ translate( 'Continue' ) }
				</Button>
				{ currentStep === STEP_ABOUT_YOU && (
					<p className="a4a-signup-v3-tos">
						{ translate(
							'By continuing, you agree to the {{link}}Automattic for Agencies Platform Agreement{{/link}}.',
							{
								components: {
									link: (
										<ExternalLink
											href="https://automattic.com/for-agencies/platform-agreement/"
											children={ null }
										/>
									),
								},
							}
						) }
					</p>
				) }
			</div>
		</div>
	);
}
