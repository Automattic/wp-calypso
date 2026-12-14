import { recordTracksEvent } from '@automattic/calypso-analytics';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { isMcpOAuthRedirect } from 'calypso/blocks/login/utils/is-mcp-oauth-redirect';
import { shouldUseMagicCode } from 'calypso/blocks/login/utils/should-use-magic-code';
import MailIcon from 'calypso/components/social-icons/mail';
import { useSelector, useDispatch } from 'calypso/state';
import { resetMagicLoginRequestForm } from 'calypso/state/login/magic-login/actions';
import { getRedirectToOriginal, isFormDisabled } from 'calypso/state/login/selectors';
import isWooJPCFlow from 'calypso/state/selectors/is-woo-jpc-flow';

import '@automattic/components/styles/wp-button-override.scss';
import './style.scss';

type MagicLoginButtonProps = {
	loginUrl: string;
	isJetpack?: boolean;
	onClick?: () => void;
};

export const MagicLoginButton = ( { loginUrl, isJetpack, onClick }: MagicLoginButtonProps ) => {
	const translate = useTranslate();
	const isDisabled = useSelector( isFormDisabled );
	const dispatch = useDispatch();
	const redirectTo = useSelector( getRedirectToOriginal );
	const isWooJPC = useSelector( isWooJPCFlow );
	const isMagicCodeEnabled = shouldUseMagicCode( {
		isJetpack,
		isMcpOAuth: ! isWooJPC && isMcpOAuthRedirect( redirectTo ),
	} );

	const handleClick = () => {
		recordTracksEvent( 'calypso_login_magic_login_request_click', {
			origin: 'login-links',
		} );

		onClick?.();
		dispatch( resetMagicLoginRequestForm() );
	};

	return (
		<Button
			className="a8c-components-wp-button social-buttons__button magic-login-link"
			disabled={ isDisabled }
			href={ loginUrl }
			onClick={ handleClick }
			data-e2e-link="magic-login-link"
			key="magic-login-link"
			variant="secondary"
			__next40pxDefaultSize
		>
			<MailIcon width="20" height="20" isDisabled={ isDisabled } />
			<span className="social-buttons__service-name">
				{ isMagicCodeEnabled
					? translate( 'Email me a login code' )
					: translate( 'Email me a login link' ) }
			</span>
		</Button>
	);
};

export default MagicLoginButton;
