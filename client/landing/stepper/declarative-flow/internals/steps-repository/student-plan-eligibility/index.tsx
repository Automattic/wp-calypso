import { useHasEnTranslation } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { createInterpolateElement } from '@wordpress/element';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'calypso/state';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { getCurrentUserEmail } from 'calypso/state/current-user/selectors';
import { useFlowLocale } from '../../../../hooks/use-flow-locale';
import { withLocale } from '../../../helpers/with-locale';
import ConfirmEmail from './confirm-email';
import { useStudentPlanEligibility } from './hooks/use-student-plan-eligibility';
import { useStudentPlanSite } from './hooks/use-student-plan-site';
import SchoolEmailRequired from './school-email-required';
import { Screen } from './screen';
import type { Step as StepType } from '../../types';

import './style.scss';

const StudentPlanEligibility: StepType< {
	submits: {
		eligible: true;
	};
} > = function StudentPlanEligibility( { navigation } ) {
	const { __ } = useI18n();
	const hasEnTranslation = useHasEnTranslation();
	const dispatch = useDispatch();
	const locale = useFlowLocale();
	const email = useSelector( getCurrentUserEmail ) ?? '';
	const { data, isError, isFetching, isRefetchError, refetch } = useStudentPlanEligibility();
	const reason = data?.reason;
	const studentPlanSite = useStudentPlanSite( reason === 'already_owned' );
	// `isBusy` doesn't disable the button, so a click during a check joins it instead of
	// sending another request to the rate-limited endpoint.
	const checkAgain = () => refetch( { cancelRefetch: false } );

	useEffect( () => {
		if ( reason === 'eligible' ) {
			navigation.submit?.( { eligible: true } );
		}
	}, [ reason ] ); // eslint-disable-line react-hooks/exhaustive-deps

	if ( isError && ! data ) {
		return (
			<Screen
				title={ __( 'We couldn’t check your email' ) }
				subText={ __( 'Something went wrong. Please try again.' ) }
			>
				<Step.PrimaryButton onClick={ checkAgain } isBusy={ isFetching }>
					{ __( 'Try again' ) }
				</Step.PrimaryButton>
			</Screen>
		);
	}

	if ( ! data || reason === 'eligible' ) {
		return <Step.Loading />;
	}

	if ( reason === 'unverified' ) {
		return (
			<ConfirmEmail
				email={ email }
				onConfirmed={ checkAgain }
				isChecking={ isFetching }
				checkFailed={ isRefetchError }
			/>
		);
	}

	if ( reason === 'already_owned' ) {
		// Until the new strings are translated, other locales keep the previous, translated copy.
		const site =
			hasEnTranslation(
				'We noticed that your account (<email />) already has an active Student plan for <site />.'
			) && hasEnTranslation( 'Go to my site' )
				? studentPlanSite
				: null;

		let subText;
		if ( site ) {
			subText = createInterpolateElement(
				/* translators: <email /> is the email address of the account and <site /> the address of the site that has the plan. */
				__(
					'We noticed that your account (<email />) already has an active Student plan for <site />.'
				),
				{
					email: <strong>{ email }</strong>,
					site: <strong>{ site.domain }</strong>,
				}
			);
		} else if (
			hasEnTranslation(
				'We noticed that your account (<email />) already has an active Student plan.'
			)
		) {
			subText = createInterpolateElement(
				/* translators: <email /> is the email address of the account. */
				__( 'We noticed that your account (<email />) already has an active Student plan.' ),
				{ email: <strong>{ email }</strong> }
			);
		} else {
			subText = __(
				'Your account already has an active Student plan. You can find it with your sites and purchases.'
			);
		}

		return (
			<Screen title={ __( 'You already have the Student plan' ) } subText={ subText }>
				<div className="student-plan-eligibility__actions">
					{ site ? (
						<Step.PrimaryButton href={ `/home/${ site.slug }` }>
							{ __( 'Go to my site' ) }
						</Step.PrimaryButton>
					) : (
						<Step.PrimaryButton href="/sites">{ __( 'Go to my sites' ) }</Step.PrimaryButton>
					) }
					<Step.SecondaryButton href="/me/purchases">
						{ __( 'View purchases' ) }
					</Step.SecondaryButton>
				</div>
			</Screen>
		);
	}

	const signUpWithSchoolEmail = () =>
		dispatch( redirectToLogout( window.location.origin + withLocale( '/setup/student', locale ) ) );

	return (
		<SchoolEmailRequired
			email={ email }
			locale={ locale }
			onSignUpWithSchoolEmail={ signUpWithSchoolEmail }
		/>
	);
};

export default StudentPlanEligibility;
