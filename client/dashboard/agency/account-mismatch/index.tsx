import { __, sprintf } from '@wordpress/i18n';
import { useContext } from 'react';
import { AuthContext, switchAccount } from '../../app/auth';
import Notice, { NoticeActionButton, NoticeActionLink } from '../../components/notice';
import { PageHeader } from '../../components/page-header';
import PageLayout from '../../components/page-layout';
import { a4aLink, wpcomLink } from '../../utils/link';
import { clearSignupRedirect } from '../lib/signup-redirect-loop';

export default function AgencyAccountMismatch() {
	const auth = useContext( AuthContext );

	const handleLogout = async () => {
		clearSignupRedirect();
		try {
			await auth?.logout();
		} catch {
			window.location.href = wpcomLink( '/log-in' );
		}
	};

	const handleSwitchAccount = async () => {
		clearSignupRedirect();
		if ( auth ) {
			await switchAccount( auth.user );
		} else {
			window.location.href = wpcomLink( '/log-in' );
		}
	};

	const message = auth
		? sprintf(
				/* translators: %s: the email address of the signed-in WordPress.com account. */
				__(
					'You’re signed in as %s, which isn’t part of an agency. If your agency uses another WordPress.com account, switch to that account.'
				),
				auth.user.email
			)
		: __(
				'This account isn’t part of an agency. If your agency uses another WordPress.com account, switch to that account.'
			);

	return (
		<PageLayout
			size="small"
			header={ <PageHeader title={ __( 'This account isn’t part of an agency' ) } /> }
			notices={
				<Notice
					variant="warning"
					actions={
						<>
							<NoticeActionButton variant="solid" onClick={ handleSwitchAccount }>
								{ __( 'Use a different account' ) }
							</NoticeActionButton>
							<NoticeActionButton variant="outline" onClick={ handleLogout }>
								{ __( 'Log out' ) }
							</NoticeActionButton>
							<NoticeActionLink href={ a4aLink( '/signup' ) }>{ __( 'Sign up' ) }</NoticeActionLink>
							<NoticeActionLink
								href={ wpcomLink( '/help' ) }
								openInNewTab
								rel="noopener noreferrer"
							>
								{ __( 'Contact support' ) }
							</NoticeActionLink>
						</>
					}
				>
					{ message }
				</Notice>
			}
		></PageLayout>
	);
}
