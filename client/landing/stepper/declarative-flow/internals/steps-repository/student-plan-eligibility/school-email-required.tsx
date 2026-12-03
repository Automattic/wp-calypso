import { localizeUrl, useHasEnTranslation } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { withLocale } from '../../../helpers/with-locale';
import { Screen } from './screen';

type SchoolEmailRequiredProps = {
	email: string;
	locale: string;
	onSignUpWithSchoolEmail: () => void;
};

const TITLE = 'You need a school email to purchase the Student plan';
const SUB_TEXT =
	'The account you are logged in with is using <email />. To purchase the Student plan, you will need to use an email ending with .edu, .ac.uk or .ac.jp.';
const SIGN_OUT = 'Sign out to create a new account with your school email';
const UPDATE_EMAIL = 'Or <link>update the email of this account</link>';
const OTHER_OPTIONS =
	'If your school does not provide emails, you can <teacherLink>ask your teacher to request access</teacherLink> for your entire class, completely for free during the first year. If your teacher already applied and you have an invitation code, you can <codeLink>redeem it here</codeLink>, or continue with <plansLink>other WordPress.com plans</plansLink>.';

const SchoolEmailRequired = ( {
	email,
	locale,
	onSignUpWithSchoolEmail,
}: SchoolEmailRequiredProps ) => {
	const { __ } = useI18n();
	const hasEnTranslation = useHasEnTranslation();

	// Until the new strings are translated, other locales keep the previous, translated screen.
	if (
		! [ TITLE, SUB_TEXT, SIGN_OUT, UPDATE_EMAIL, OTHER_OPTIONS ].every( ( text ) =>
			hasEnTranslation( text )
		)
	) {
		return (
			<Screen
				title={ __( 'The Student plan needs a school email' ) }
				subText={ sprintf(
					/* translators: %s is the email address of the account. */
					__(
						'Your account uses %s. To get the Student plan on your own, sign up with a school email ending in .edu, .ac.uk or .ac.jp.'
					),
					email
				) }
			>
				<div className="student-plan-eligibility__actions">
					<Step.PrimaryButton onClick={ onSignUpWithSchoolEmail }>
						{ __( 'Sign up with my school email' ) }
					</Step.PrimaryButton>
				</div>
				<p className="student-plan-eligibility__note">
					{ __(
						'No school email? Ask your teacher to apply for your class. Approved classes get a free first year.'
					) }
				</p>
				<ul className="student-plan-eligibility__links">
					<li>
						<a href="https://wp.com/education" target="_blank" rel="noopener noreferrer">
							{ __( 'Share with your teacher' ) }
						</a>
					</li>
					<li>
						<a href={ withLocale( '/setup/education', locale ) }>
							{ __( 'Have an invitation code?' ) }
						</a>
					</li>
				</ul>
				<p className="student-plan-eligibility__footer">
					<a href={ withLocale( '/setup/onboarding', locale ) }>
						{ __( 'Continue with other WordPress.com plans' ) }
					</a>
				</p>
			</Screen>
		);
	}

	return (
		<Screen
			title={ __( 'You need a school email to purchase the Student plan' ) }
			subText={ createInterpolateElement(
				/* translators: <email /> is the email address of the account. */
				__(
					'The account you are logged in with is using <email />. To purchase the Student plan, you will need to use an email ending with .edu, .ac.uk or .ac.jp.'
				),
				{ email: <strong>{ email }</strong> }
			) }
		>
			<div className="student-plan-eligibility__actions">
				<Step.PrimaryButton onClick={ onSignUpWithSchoolEmail }>
					{ __( 'Sign out to create a new account with your school email' ) }
				</Step.PrimaryButton>
			</div>
			<p className="student-plan-eligibility__note">
				{ createInterpolateElement( __( 'Or <link>update the email of this account</link>' ), {
					link: <a href="/me/account" />,
				} ) }
			</p>
			<p className="student-plan-eligibility__footer">
				{ createInterpolateElement(
					__(
						'If your school does not provide emails, you can <teacherLink>ask your teacher to request access</teacherLink> for your entire class, completely for free during the first year. If your teacher already applied and you have an invitation code, you can <codeLink>redeem it here</codeLink>, or continue with <plansLink>other WordPress.com plans</plansLink>.'
					),
					{
						teacherLink: (
							<a
								href={ localizeUrl( 'https://wordpress.com/education/', locale ) }
								target="_blank"
								rel="noopener noreferrer"
							/>
						),
						codeLink: <a href={ withLocale( '/setup/education', locale ) } />,
						plansLink: <a href={ localizeUrl( 'https://wordpress.com/pricing/', locale ) } />,
					}
				) }
			</p>
		</Screen>
	);
};

export default SchoolEmailRequired;
