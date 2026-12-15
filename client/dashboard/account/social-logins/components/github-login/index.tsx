import OAuth2Login from '../oauth2-login';
import type { SocialLoginButtonProps } from '../../types';

export default function GitHubLogin( props: SocialLoginButtonProps ) {
	return <OAuth2Login service="github" { ...props } />;
}
