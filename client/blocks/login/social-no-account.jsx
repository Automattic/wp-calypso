import { Card, FormInputValidation } from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import { capitalize } from '@automattic/js-utils';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { useLayoutEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useLoginContext } from 'calypso/login/login-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';

/**
 * Shown when a social identity (e.g. Claude) is connected to no account and no account has its
 * email: create an account with it, or log in to the account it should be connected to.
 */
export default function SocialNoAccount( {
	service,
	email,
	isCreatingAccount,
	createError,
	onCreateAccount,
	onHasAccount,
} ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const { setHeaders } = useLoginContext();
	const serviceName = capitalize( service );

	// Before paint, because the page shows its heading again as this takes over from the spinner.
	useLayoutEffect( () => {
		const recordLinkClick = ( eventName ) =>
			dispatch( recordTracksEvent( eventName, { social_account_type: service } ) );

		setHeaders?.( {
			heading: translate( 'Create an account or log in' ),
			subHeading: email
				? translate(
						'We couldn’t find a WordPress.com account for {{strong}}%(email)s{{/strong}}.',
						{
							args: { email },
							components: { strong: <strong /> },
						}
					)
				: translate( 'We couldn’t find a WordPress.com account for your %(service)s email.', {
						args: { service: serviceName },
					} ),
			subHeadingSecondary: (
				<span className="wp-login__one-login-layout-tos">
					{ translate(
						// To make any changes to this copy please speak to the legal team
						'By continuing with any of the options below, ' +
							'you agree to our {{tosLink}}Terms of Service{{/tosLink}} and' +
							' have read our {{privacyLink}}Privacy Policy{{/privacyLink}}.',
						{
							components: {
								tosLink: (
									<a
										href={ localizeUrl( 'https://automattic.com/tos/' ) }
										target="_blank"
										rel="noopener noreferrer"
										onClick={ () =>
											recordLinkClick( 'calypso_login_social_no_account_tos_link_click' )
										}
									/>
								),
								privacyLink: (
									<a
										href={ localizeUrl( 'https://automattic.com/privacy/' ) }
										target="_blank"
										rel="noopener noreferrer"
										onClick={ () =>
											recordLinkClick( 'calypso_login_social_no_account_privacy_link_click' )
										}
									/>
								),
							},
						}
					) }
				</span>
			),
		} );
	}, [ dispatch, email, service, serviceName, setHeaders, translate ] );

	const createAccount = ( event ) => {
		event.preventDefault();
		dispatch(
			recordTracksEvent( 'calypso_login_social_no_account_create_click', {
				social_account_type: service,
			} )
		);
		onCreateAccount();
	};

	const logIn = () => {
		dispatch(
			recordTracksEvent( 'calypso_login_social_no_account_log_in_click', {
				social_account_type: service,
			} )
		);
		onHasAccount();
	};

	return (
		<form className="login__social-link-confirm is-social-first" onSubmit={ createAccount }>
			<Card className="login__form">
				{ createError && <FormInputValidation isError text={ createError } /> }
				<div className="login__form-action">
					<Button
						variant="primary"
						type="submit"
						disabled={ isCreatingAccount }
						isBusy={ isCreatingAccount }
						__next40pxDefaultSize
					>
						{ translate( 'Create an account' ) }
					</Button>
					<Button
						variant="secondary"
						disabled={ isCreatingAccount }
						onClick={ logIn }
						__next40pxDefaultSize
					>
						{ translate( 'I already have an account' ) }
					</Button>
				</div>
			</Card>
		</form>
	);
}

SocialNoAccount.propTypes = {
	service: PropTypes.string.isRequired,
	// The social identity's email, when the server sent it.
	email: PropTypes.string,
	isCreatingAccount: PropTypes.bool,
	createError: PropTypes.node,
	onCreateAccount: PropTypes.func.isRequired,
	onHasAccount: PropTypes.func.isRequired,
};
