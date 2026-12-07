import { localizeUrl, useHasEnTranslation } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { withLocale } from '../../../helpers/with-locale';
import { Screen } from './screen';

type SchoolEmailRequiredProps = {
	email: string;
	locale: string;
	onSignUpWithSchoolEmail: () => void;
};

const TITLE = 'You need a school email to get the Student plan';
const SUB_TEXT =
	'You’re logged in as <email />. The Student plan needs an email ending in .edu, .ac.uk or .ac.jp.';
const UPDATE_EMAIL = 'Update the email on my account';
const ASK_TEACHER =
	'No school email? <link>Ask your teacher to apply for your whole class</link>. Approved classes get a free first year.';
const REDEEM_CODE = 'Have an invitation code? <link>Redeem it</link>.';
const OTHER_PLANS = 'Or browse <link>other WordPress.com plans</link>.';

const SchoolEmailRequired = ( {
	email,
	locale,
	onSignUpWithSchoolEmail,
}: SchoolEmailRequiredProps ) => {
	const { __ } = useI18n();
	const hasEnTranslation = useHasEnTranslation();

	// Until the new strings are translated, other locales keep the previous, translated screen.
	if (
		! [ TITLE, SUB_TEXT, UPDATE_EMAIL, ASK_TEACHER, REDEEM_CODE, OTHER_PLANS ].every( ( text ) =>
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
			title={ __( 'You need a school email to get the Student plan' ) }
			subText={ createInterpolateElement(
				/* translators: <email /> is the email address of the account. */
				__(
					'You’re logged in as <email />. The Student plan needs an email ending in .edu, .ac.uk or .ac.jp.'
				),
				{ email: <strong>{ email }</strong> }
			) }
		>
			<div className="student-plan-eligibility__actions">
				<Step.PrimaryButton onClick={ onSignUpWithSchoolEmail }>
					{ __( 'Sign up with my school email' ) }
				</Step.PrimaryButton>
			</div>
			<p className="student-plan-eligibility__note">
				<a href={ dashboardLink( '/me/account' ) }>{ __( 'Update the email on my account' ) }</a>
			</p>
			<div className="student-plan-eligibility__options">
				<p>
					{ createInterpolateElement(
						__(
							'No school email? <link>Ask your teacher to apply for your whole class</link>. Approved classes get a free first year.'
						),
						{
							link: (
								<a
									href={ localizeUrl( 'https://wordpress.com/education/', locale ) }
									target="_blank"
									rel="noopener noreferrer"
								/>
							),
						}
					) }
				</p>
				<p>
					{ createInterpolateElement( __( 'Have an invitation code? <link>Redeem it</link>.' ), {
						link: <a href={ withLocale( '/setup/education', locale ) } />,
					} ) }
				</p>
				<p>
					{ createInterpolateElement( __( 'Or browse <link>other WordPress.com plans</link>.' ), {
						link: <a href={ localizeUrl( 'https://wordpress.com/pricing/', locale ) } />,
					} ) }
				</p>
			</div>
		</Screen>
	);
};

export default SchoolEmailRequired;
