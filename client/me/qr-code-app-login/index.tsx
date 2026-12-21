import { Card } from '@automattic/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import QRCodeAppLogin from 'calypso/blocks/qr-code-app-login';
import DocumentHead from 'calypso/components/data/document-head';
import EmailUnverifiedNotice from 'calypso/components/email-verification/email-verification-gate/email-unverified-notice';
import HeaderCake from 'calypso/components/header-cake';
import Main from 'calypso/components/main';
import NavigationHeader from 'calypso/components/navigation-header';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { useDispatch, useSelector } from 'calypso/state';
import { fetchCurrentUser } from 'calypso/state/current-user/actions';
import {
	getCurrentUserEmail,
	isCurrentUserEmailVerified,
} from 'calypso/state/current-user/selectors';

import './style.scss';

export default function QRCodeAppLoginPage() {
	const translate = useTranslate();
	const title = translate( 'Sign in to mobile app' );
	const dispatch = useDispatch();
	const isEmailVerified = useSelector( isCurrentUserEmailVerified );
	const userEmail = useSelector( getCurrentUserEmail );

	useEffect( () => {
		if ( isEmailVerified ) {
			return;
		}
		const refreshUser = () => dispatch( fetchCurrentUser() );
		window.addEventListener( 'focus', refreshUser );
		return () => window.removeEventListener( 'focus', refreshUser );
	}, [ dispatch, isEmailVerified ] );

	return (
		<Main wideLayout className="qr-code-app-login-page">
			<PageViewTracker path="/me/security/qr-login" title="Me > QR Code App Login" />
			<DocumentHead title={ title } />
			<NavigationHeader navigationItems={ [] } title={ translate( 'Security' ) } />
			<HeaderCake backText={ translate( 'Back' ) } backHref="/me/security">
				{ title }
			</HeaderCake>
			{ ! isEmailVerified && (
				<EmailUnverifiedNotice
					userEmail={ userEmail }
					noticeText={ translate(
						'You need to verify your email address before you can sign in with a QR code.'
					) }
					noticeStatus="is-warning"
				/>
			) }
			<Card className="qr-code-app-login-page__card">
				<QRCodeAppLogin disabled={ ! isEmailVerified } />
			</Card>
		</Main>
	);
}
