import OAuth2Login from '../oauth2-login';
import type { SocialLoginButtonProps } from '../../types';

export default function PayPalLogin( props: SocialLoginButtonProps ) {
	return <OAuth2Login service="paypal" { ...props } />;
}
