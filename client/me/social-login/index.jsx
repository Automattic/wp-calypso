import config from '@automattic/calypso-config';
import { CompactCard } from '@automattic/components';
import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component } from 'react';
import { connect } from 'react-redux';
import DocumentHead from 'calypso/components/data/document-head';
import HeaderCake from 'calypso/components/header-cake';
import Main from 'calypso/components/main';
import NavigationHeader from 'calypso/components/navigation-header';
import Notice from 'calypso/components/notice';
import AppleIcon from 'calypso/components/social-icons/apple';
import ClaudeIcon from 'calypso/components/social-icons/claude';
import GitHubIcon from 'calypso/components/social-icons/github';
import GoogleIcon from 'calypso/components/social-icons/google';
import PayPalIcon from 'calypso/components/social-icons/paypal';
import { shouldShowSignInWithClaude } from 'calypso/dashboard/utils/sign-in-with-claude';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import twoStepAuthorization from 'calypso/lib/two-step-authorization';
import ReauthRequired from 'calypso/me/reauth-required';
import SecuritySectionNav from 'calypso/me/security-section-nav';
import { getRequestError } from 'calypso/state/login/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import SocialLoginService from './service';

import './style.scss';

class SocialLogin extends Component {
	static displayName = 'SocialLogin';

	static propTypes = {
		errorUpdatingSocialConnection: PropTypes.object,
		path: PropTypes.string,
		showClaude: PropTypes.bool,
		socialService: PropTypes.string,
		socialServiceResponse: PropTypes.object,
		translate: PropTypes.func.isRequired,
	};

	renderRedirectService( service, icon, label, connectedLink ) {
		const { path, socialService, socialServiceResponse } = this.props;

		return (
			<SocialLoginService
				service={ service }
				label={ label }
				icon={ icon }
				connectedLink={ connectedLink }
				redirectUri={ typeof window !== 'undefined' ? window.location.origin + path : null }
				socialServiceResponse={ socialService === service ? socialServiceResponse : null }
			/>
		);
	}

	renderContent() {
		const { translate, errorUpdatingSocialConnection, showClaude } = this.props;

		return (
			<div>
				{ errorUpdatingSocialConnection && (
					<Notice status="is-error" showDismiss={ false }>
						{ errorUpdatingSocialConnection.message }
					</Notice>
				) }

				<CompactCard className="social-login__description">
					{ translate( 'Log in faster with the accounts you already use.' ) }
				</CompactCard>

				<SocialLoginService service="google" icon={ <GoogleIcon /> } />

				{ config.isEnabled( 'sign-in-with-apple' ) &&
					this.renderRedirectService( 'apple', <AppleIcon /> ) }

				{ showClaude &&
					this.renderRedirectService(
						'claude',
						<ClaudeIcon />,
						'Claude',
						<a href="/me/connect-claude" target="_blank" rel="noopener noreferrer">
							{ translate( 'Use Claude with your WordPress.com sites' ) }
						</a>
					) }

				{ this.renderRedirectService( 'github', <GitHubIcon />, 'GitHub' ) }

				{ config.isEnabled( 'sign-in-with-paypal' ) &&
					this.renderRedirectService( 'paypal', <PayPalIcon />, 'PayPal' ) }
			</div>
		);
	}

	render() {
		const { path, translate } = this.props;
		const useCheckupMenu = config.isEnabled( 'security/security-checkup' );
		const title = useCheckupMenu ? translate( 'Social Logins' ) : translate( 'Social Login' );

		return (
			<Main wideLayout className="security social-login">
				<PageViewTracker path="/me/security/social-login" title="Me > Social Login" />
				<DocumentHead title={ title } />

				<NavigationHeader navigationItems={ [] } title={ translate( 'Security' ) } />

				{ ! useCheckupMenu && <SecuritySectionNav path={ path } /> }
				{ useCheckupMenu && (
					<HeaderCake backText={ translate( 'Back' ) } backHref="/me/security">
						{ title }
					</HeaderCake>
				) }

				<ReauthRequired twoStepAuthorization={ twoStepAuthorization } />

				{ this.renderContent() }
			</Main>
		);
	}
}

export default connect( ( state ) => ( {
	errorUpdatingSocialConnection: getRequestError( state ),
	showClaude: shouldShowSignInWithClaude(
		getCurrentQueryArguments( state ),
		getInitialQueryArguments( state )
	),
} ) )( localize( SocialLogin ) );
