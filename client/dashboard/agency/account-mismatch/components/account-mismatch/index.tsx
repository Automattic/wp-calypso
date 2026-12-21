import { __, sprintf } from '@wordpress/i18n';
import { useContext } from 'react';
import { AuthContext, switchAccount } from '../../../../app/auth';
import { useAppContext } from '../../../../app/context';
import { useHelpCenter } from '../../../../app/help-center';
import DefaultHelpCenter from '../../../../app/help-center/help-center';
import Notice, { NoticeActionButton, NoticeActionLink } from '../../../../components/notice';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { wpcomLink } from '../../../../utils/link';
import { clearSignupRedirect } from '../../utils';

export default function AgencyAccountMismatch() {
	const auth = useContext( AuthContext );
	const { supports, components } = useAppContext();
	const HelpCenter = components.helpCenter ?? DefaultHelpCenter;
	const { setShowHelpCenter } = useHelpCenter();
	const canOpenHelpCenter = supports.help && !! auth;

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
							{ canOpenHelpCenter ? (
								<NoticeActionButton variant="outline" onClick={ () => setShowHelpCenter( true ) }>
									{ __( 'Contact support' ) }
								</NoticeActionButton>
							) : (
								<NoticeActionLink href={ wpcomLink( '/help' ) } openInNewTab>
									{ __( 'Contact support' ) }
								</NoticeActionLink>
							) }
						</>
					}
				>
					{ message }
				</Notice>
			}
		>
			{ canOpenHelpCenter && <HelpCenter /> }
		</PageLayout>
	);
}
