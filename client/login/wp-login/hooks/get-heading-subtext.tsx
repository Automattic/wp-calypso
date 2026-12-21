import { localizeUrl } from '@automattic/i18n-utils';
import { type LocalizeProps } from 'i18n-calypso';
import { getTwoFactorHelpText } from 'calypso/blocks/login/two-factor-authentication/get-two-factor-help-text';
import { getSocialServiceLabel } from 'calypso/blocks/login/utils/focused-social-linking';
import { getLoginCopy } from 'calypso/jetpack-connect/connection-content';
import type { PartnerConfig } from 'calypso/lib/partner-branding';

interface Props {
	isSocialFirst: boolean;
	twoFactorAuthType: string;
	hasTwoFactorEmailNonce?: boolean;
	action?: string;
	isWooJPC?: boolean;
	partnerConfig?: PartnerConfig | null;
	isUnifiedConnectionFlow?: boolean;
	connectorPlugins?: string[];
	/**
	 * The service being linked on the focused "confirm it's you" screen, when that screen shows.
	 */
	focusedLinkingService?: string | null;
	/**
	 * The email of the existing account that the focused link screen asks the user to confirm.
	 */
	focusedLinkingEmail?: string | null;
	translate: LocalizeProps[ 'translate' ];
}

/**
 * TODO This will be replaced by a hook in the future.
 */
const getHeadingSubText = ( {
	isSocialFirst,
	twoFactorAuthType,
	hasTwoFactorEmailNonce,
	action,
	translate,
	isWooJPC,
	partnerConfig,
	isUnifiedConnectionFlow,
	connectorPlugins,
	focusedLinkingService,
	focusedLinkingEmail,
}: Props ) => {
	if ( ! isSocialFirst ) {
		return null;
	}

	if ( twoFactorAuthType ) {
		const primary = getTwoFactorHelpText( twoFactorAuthType, !! hasTwoFactorEmailNonce, translate );

		return primary ? { primary, secondary: null } : null;
	}

	// The focused link screen has no social buttons, so the terms that cover them don't apply.
	if ( focusedLinkingService && focusedLinkingEmail && 'lostpassword' !== action ) {
		return {
			primary: translate(
				'You already have a WordPress.com account for {{strong}}%(email)s{{/strong}}. Confirm it’s you to connect %(service)s.',
				{
					args: {
						email: focusedLinkingEmail,
						service: getSocialServiceLabel( focusedLinkingService ),
					},
					components: {
						strong: <strong />,
					},
				}
			),
			secondary: null,
		};
	}

	const tos = (
		<span className="wp-login__one-login-layout-tos">
			{ partnerConfig
				? translate(
						'By continuing with any of the options below, you agree to our {{tosLink}}Terms of Service{{/tosLink}} and have read our {{privacyLink}}Privacy Policy{{/privacyLink}}. WordPress.com is used to manage your account.',
						{
							components: {
								tosLink: (
									<a
										href={ localizeUrl( 'https://automattic.com/tos/' ) }
										target="_blank"
										rel="noopener noreferrer"
									/>
								),
								privacyLink: (
									<a
										href={ localizeUrl( 'https://automattic.com/privacy/' ) }
										target="_blank"
										rel="noopener noreferrer"
									/>
								),
							},
						}
					)
				: translate(
						'By continuing with any of the options below, you agree to our {{tosLink}}Terms of Service{{/tosLink}} and have read our {{privacyLink}}Privacy Policy{{/privacyLink}}.',
						{
							components: {
								tosLink: (
									<a
										href={ localizeUrl( 'https://automattic.com/tos/' ) }
										target="_blank"
										rel="noopener noreferrer"
									/>
								),
								privacyLink: (
									<a
										href={ localizeUrl( 'https://automattic.com/privacy/' ) }
										target="_blank"
										rel="noopener noreferrer"
									/>
								),
							},
						}
					) }
		</span>
	);

	// Unified connection flow: a prominent, dotcom-styled
	// subtitle sourced from the shared resolver sits between the H1 and the
	// existing ToS line. The resolver returns the family-driven benefit
	// clause for the active plugin set; the ToS keeps its established
	// subtle styling underneath. Lostpassword keeps the standard
	// reset-instructions copy.
	if ( isUnifiedConnectionFlow && 'lostpassword' !== action ) {
		return {
			primary: getLoginCopy( connectorPlugins ).subtitle,
			secondary: tos,
		};
	}

	const primary = isWooJPC
		? translate(
				"To access all of the features and functionality of the extensions you've chosen, you'll first need to connect your store to an account."
			)
		: tos;

	const secondary = isWooJPC && 'lostpassword' !== action ? tos : null;

	return {
		primary:
			'lostpassword' === action
				? translate(
						"Please enter your username or email address. You'll receive a link to create a new password via email."
					)
				: primary,
		secondary,
	};
};

export default getHeadingSubText;
