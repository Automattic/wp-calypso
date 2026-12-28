import { recordTracksEvent } from '@automattic/calypso-analytics';
import { localizeUrl } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { Button } from '@wordpress/components';
import { useState, createInterpolateElement } from '@wordpress/element';
import { chevronLeft } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { FormDivider } from 'calypso/blocks/authentication';
import { isGravatarOAuth2Client } from 'calypso/lib/oauth2-clients';
import { AccountCreateReturn } from 'calypso/lib/signup/api/type';
import { isExistingAccountError } from 'calypso/lib/signup/is-existing-account-error';
import { addQueryArgs } from 'calypso/lib/url';
import { useSelector } from 'calypso/state';
import { getCurrentOAuth2Client } from 'calypso/state/oauth2-clients/ui/selectors';
import getIsWoo from 'calypso/state/selectors/get-is-woo';
import { EmailTrackingConsent, useEmailTrackingConsent } from './email-tracking-consent';
import PasswordlessSignupForm from './passwordless';
import SocialSignupForm from './social';
import type { SignupAllowedService } from 'calypso/components/social-buttons/utils';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';
import type { JSX } from 'react';
import './style.scss';

interface QueryArgs {
	redirect_to?: string;
}

interface SignupFormSocialFirst {
	mcpOAuthAttempt?: McpOAuthAttempt | null;
	mcpSignupHidden?: boolean;
	goToNextStep: ( data: AccountCreateReturn ) => void;
	stepName: string;
	flowName: string;
	redirectToAfterLoginUrl: string;
	logInUrl: string;
	onLogInClick?: () => void;
	socialServiceResponse: object;
	handleSocialResponse: (
		service: string,
		access_token: string,
		id_token: string | null,
		userData: {
			password: string;
			email: string;
			extra: { first_name: string; last_name: string; username_hint: string };
		} | null,
		attempt?: McpOAuthAttempt | null
	) => void;
	onCreateAccountSuccess?: ( data: AccountCreateReturn ) => void;
	queryArgs: QueryArgs;
	userEmail: string;
	notice: JSX.Element | false;
	isSocialFirst: boolean;
	backButtonInFooter?: boolean;
	passDataToNextStep?: boolean;
	emailLabelText?: string;
	isEmailFirstVariant?: boolean;
	isEmailAtBottom?: boolean;
	isMobileCompactVariant?: boolean;
	/**
	 * Renders the "Have an account? Log in" line below the buttons. The email-first variants
	 * always render it.
	 */
	showLoginLink?: boolean;
	/**
	 * Shows an envelope instead of the WordPress.com logo on the email button.
	 */
	showEnvelopeIcon?: boolean;
	allowedSocialServices?: SignupAllowedService[];
	customTosElement?: JSX.Element;
	/**
	 * Names the signup's origin to the backend, which picks the activation email and its link.
	 */
	activationEmailFrom?: string;
}

const options = {
	tosLink: (
		<a
			href={ localizeUrl( 'https://automattic.com/tos/' ) }
			onClick={ () => recordTracksEvent( 'calypso_signup_tos_link_click' ) }
			target="_blank"
			rel="noopener noreferrer"
		/>
	),
	privacyLink: (
		<a
			href={ localizeUrl( 'https://automattic.com/privacy/' ) }
			onClick={ () => recordTracksEvent( 'calypso_signup_privacy_link_click' ) }
			target="_blank"
			rel="noopener noreferrer"
		/>
	),
};

type Screen = 'initial' | 'email';

// ToS copy for the mobile-compact signup layout. Rendered inside the form below
// the sign-up options, kept as its own component so the legal links and the
// translation string live in one location.
export const MobileCompactTosNotice = () => {
	const { __ } = useI18n();
	const tosText = createInterpolateElement(
		__(
			'By continuing with any of the options above, you agree to our <tosLink>Terms of Service</tosLink> and have read our <privacyLink>Privacy Policy</privacyLink>.'
		),
		options
	);
	return <p className="signup-form-social-first__tos-link">{ tosText }</p>;
};

const SignupFormSocialFirst = ( {
	mcpOAuthAttempt,
	mcpSignupHidden,
	goToNextStep,
	stepName,
	flowName,
	redirectToAfterLoginUrl,
	logInUrl,
	onLogInClick,
	socialServiceResponse,
	handleSocialResponse,
	onCreateAccountSuccess,
	queryArgs,
	userEmail,
	notice,
	isSocialFirst,
	passDataToNextStep,
	backButtonInFooter = true,
	emailLabelText,
	isEmailFirstVariant,
	isEmailAtBottom,
	isMobileCompactVariant,
	showLoginLink,
	showEnvelopeIcon,
	allowedSocialServices,
	customTosElement,
	activationEmailFrom,
}: SignupFormSocialFirst ) => {
	// A prefilled address opens the email panel without a method selection.
	const [ selectedStep, setCurrentStep ] = useState< Screen | 'prefilled' >(
		userEmail ? 'prefilled' : 'initial'
	);
	const currentStep = selectedStep === 'prefilled' ? 'email' : selectedStep;
	const { __ } = useI18n();
	const oauth2Client = useSelector( getCurrentOAuth2Client );
	const isWoo = useSelector( getIsWoo );
	const isGravatar = isGravatarOAuth2Client( oauth2Client );
	const emailTrackingConsent = useEmailTrackingConsent();
	// One answer for every signup option, so it is shown on each screen.
	const emailTrackingConsentCheckbox = emailTrackingConsent.isAsked && (
		<EmailTrackingConsent
			checked={ emailTrackingConsent.hasAgreed }
			onChange={ emailTrackingConsent.setHasAgreed }
		/>
	);

	const renderTermsOfService = () => {
		// Custom ToS element takes priority (from partner branding)
		if ( customTosElement ) {
			return <p className="signup-form-social-first__tos-link">{ customTosElement }</p>;
		}

		let tosText;

		if ( isWoo ) {
			tosText = createInterpolateElement(
				__( 'By continuing, you agree to our <tosLink>Terms of Service</tosLink>.' ),
				options
			);
		} else if ( isGravatar ) {
			tosText = createInterpolateElement(
				__(
					'By entering your email address, you agree to our <tosLink>Terms of Service</tosLink> and have read our <privacyLink>Privacy Policy</privacyLink>.'
				),
				options
			);
		} else {
			tosText = createInterpolateElement(
				__(
					'By continuing with any of the options listed, you agree to our <tosLink>Terms of Service</tosLink> and have read our <privacyLink>Privacy Policy</privacyLink>.'
				),
				options
			);
		}

		return (
			<p
				className={ clsx( 'signup-form-social-first__tos-link', {
					'is-left-aligned': isEmailFirstVariant,
				} ) }
			>
				{ tosText }
			</p>
		);
	};

	const renderEmailStepTermsOfService = () => {
		return (
			<p className="signup-form-social-first__email-tos-link">
				{ createInterpolateElement(
					__(
						'By clicking "Continue," you agree to our <tosLink>Terms of Service</tosLink> and have read our <privacyLink>Privacy Policy</privacyLink>.'
					),
					options
				) }
			</p>
		);
	};

	// This component uses a technique from this video https://www.youtube.com/watch?v=8327_1PINWI
	// to handle the visibility of the steps while preserving their layout properties and avoiding shifts.
	const getVisibilityClassName = ( step: Screen ) => {
		return clsx( 'signup-form-social-first-screen', {
			visible: currentStep === step,
		} );
	};

	// Shared by every branch that renders the email form, so the conversion-critical
	// existing-account redirect lives in one place.
	const passwordlessFormProps = {
		mcpOAuthAttempt,
		stepName,
		flowName,
		activationEmailFrom,
		goToNextStep,
		logInUrl,
		queryArgs,
		labelText: emailLabelText ?? __( 'Your email' ),
		submitButtonLabel: __( 'Continue' ),
		userEmail,
		passDataToNextStep,
		onCreateAccountError: ( error: { error: string }, email: string ) => {
			if ( isExistingAccountError( error.error ) ) {
				window.location.assign(
					addQueryArgs(
						{
							email_address: email,
							is_signup_existing_account: true,
							redirect_to: queryArgs?.redirect_to,
						},
						logInUrl
					)
				);
			}
		},
		onCreateAccountSuccess,
		inputPlaceholder: isGravatar ? __( 'Enter your email address' ) : undefined,
		submitButtonLoadingLabel: isGravatar ? __( 'Continue' ) : undefined,
	};

	// Both screens stay mounted (stacked, toggled via CSS visibility) and share the
	// global Blackbox singleton, so at most one PasswordlessSignupForm may be
	// unsuspended at a time — each instance gates on its own screen being active.
	const emailLoginBlock = isEmailFirstVariant ? (
		<div className="signup-form-social-first-email">
			<PasswordlessSignupForm
				{ ...passwordlessFormProps }
				blackboxSuspended={ currentStep !== 'initial' }
			/>
		</div>
	) : null;

	const loginLinkParagraph = (
		<p className="signup-form-social-first__login-link">
			{ createInterpolateElement( __( 'Have an account? <link>Log in</link>' ), {
				link: <Step.LinkButton href={ logInUrl } onClick={ onLogInClick } />,
			} ) }
		</p>
	);

	const emailScreen = (
		<div className="signup-form-social-first-email">
			{ emailTrackingConsentCheckbox }
			<PasswordlessSignupForm
				{ ...passwordlessFormProps }
				mcpEmailSelected={ selectedStep === 'email' }
				blackboxSuspended={ currentStep !== 'email' }
				renderTerms={ renderEmailStepTermsOfService }
				termsAfterActions
				secondaryFooterButton={
					backButtonInFooter ? undefined : (
						<Button onClick={ () => setCurrentStep( 'initial' ) } icon={ chevronLeft }>
							{ __( 'See all options' ) }
						</Button>
					)
				}
			/>
			{ backButtonInFooter ? (
				<Button
					onClick={ () => setCurrentStep( 'initial' ) }
					className="back-button"
					variant="link"
				>
					<span>{ __( 'Back' ) }</span>
				</Button>
			) : null }
		</div>
	);

	if ( isMobileCompactVariant ) {
		// In-form ToS: partner branding wins via customTosElement (rendered by
		// renderTermsOfService); otherwise the compact "options above" notice.
		const inFormTosElement = customTosElement ? renderTermsOfService() : <MobileCompactTosNotice />;
		// Mobile compact: no "Have an account? Log in" link inside the form —
		// the Log in link in the top bar covers that affordance per the Figma.
		return (
			<div className="signup-form signup-form-social-first signup-form-social-first--mobile-compact">
				{ notice }
				{ emailTrackingConsentCheckbox }
				<SocialSignupForm
					mcpOAuthAttempt={ mcpOAuthAttempt }
					mcpSignupHidden={ mcpSignupHidden }
					handleResponse={ handleSocialResponse }
					setCurrentStep={ setCurrentStep }
					socialServiceResponse={ socialServiceResponse }
					redirectToAfterLoginUrl={ redirectToAfterLoginUrl }
					disableTosText
					compact
					isSocialFirst={ isSocialFirst }
					shouldShowEmailButton={ false }
					allowedSocialServices={ allowedSocialServices }
				/>
				<FormDivider isHorizontal />
				<div className="signup-form-social-first-email">
					<PasswordlessSignupForm { ...passwordlessFormProps } />
				</div>
				{ inFormTosElement }
			</div>
		);
	}

	return (
		<div className="signup-form signup-form-social-first">
			<div className={ getVisibilityClassName( 'initial' ) }>
				{ notice }
				{ renderTermsOfService() }
				{ emailTrackingConsentCheckbox }
				{ emailLoginBlock && ! isEmailAtBottom && (
					<>
						{ emailLoginBlock }
						<FormDivider isHorizontal />
					</>
				) }
				<SocialSignupForm
					mcpOAuthAttempt={ mcpOAuthAttempt }
					mcpSignupHidden={ mcpSignupHidden }
					handleResponse={ handleSocialResponse }
					setCurrentStep={ setCurrentStep }
					socialServiceResponse={ socialServiceResponse }
					redirectToAfterLoginUrl={ redirectToAfterLoginUrl }
					disableTosText
					compact
					isSocialFirst={ isSocialFirst }
					shouldShowEmailButton={ ! isEmailFirstVariant }
					showEnvelopeIcon={ showEnvelopeIcon }
					allowedSocialServices={ allowedSocialServices }
				/>
				{ emailLoginBlock && isEmailAtBottom && (
					<>
						<FormDivider isHorizontal />
						{ emailLoginBlock }
					</>
				) }
				{ isEmailFirstVariant && loginLinkParagraph }
			</div>
			<div className={ getVisibilityClassName( 'email' ) }>{ emailScreen }</div>
			{ /* Below both screens, so it stays on screen after "Continue with email". */ }
			{ showLoginLink && ! isEmailFirstVariant && loginLinkParagraph }
		</div>
	);
};

export default SignupFormSocialFirst;
