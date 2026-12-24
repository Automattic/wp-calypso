import { __ } from '@wordpress/i18n';
import EmailVerificationNotice from '../../../../../account/qr-code-app-login/components/email-verification-notice';
import QRCodeAppLogin from '../../../../../account/qr-code-app-login/components/qr-code-app-login';
import { useAuth } from '../../../../../app/auth';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function SecurityQrLoginScreen() {
	const { user } = useAuth();
	const isEmailVerified = !! user.email_verified;

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Sign in to mobile app' ) }
				/>
			}
			notices={ isEmailVerified ? undefined : <EmailVerificationNotice /> }
		>
			<Card>
				<CardBody>
					<QRCodeAppLogin disabled={ ! isEmailVerified } />
				</CardBody>
			</Card>
		</PageLayout>
	);
}
