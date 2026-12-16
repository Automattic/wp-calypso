import config from '@automattic/calypso-config';
import { WordPressLogo } from '@automattic/components';
import { Step } from '@automattic/onboarding';
import {
	Icon,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { plus } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect } from 'react';
import { ActionButtons } from 'calypso/components/connect-screen/action-buttons';
import { ScreenLayout } from 'calypso/components/connect-screen/screen-layout';
import { UserCard } from 'calypso/components/connect-screen/user-card';
import DocumentHead from 'calypso/components/data/document-head';
import ClaudeIcon from 'calypso/components/social-icons/claude';
import { useDispatch, useSelector } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { hideMasterbar, showMasterbar } from 'calypso/state/ui/masterbar-visibility/actions';

import './style.scss';

export default function ConnectClaude() {
	const { __ } = useI18n();
	const dispatch = useDispatch();
	const user = useSelector( getCurrentUser );

	useEffect( () => {
		dispatch( hideMasterbar() );
		return () => {
			dispatch( showMasterbar() );
		};
	}, [ dispatch ] );

	return (
		<ScreenLayout containerMaxWidth="min(480px, calc(100% - 3rem))">
			<DocumentHead title={ __( 'Connect to Claude' ) } />
			<VStack spacing={ 6 }>
				<HStack justify="center" spacing={ 3 } aria-hidden="true">
					<ClaudeIcon width={ 48 } height={ 48 } />
					<Icon className="connect-claude__plus" icon={ plus } size={ 24 } />
					<WordPressLogo className="connect-claude__wordpress-logo" size={ 48 } />
				</HStack>
				<Step.Heading
					align="center"
					text={ __( 'Use Claude with WordPress.com' ) }
					subText={ __( 'Connecting lets Claude work with your WordPress.com sites.' ) }
				/>
				{ user && (
					<UserCard
						size="large"
						user={ {
							displayName: user.display_name,
							email: user.email,
							avatarUrl: user.avatar_URL,
						} }
					/>
				) }
				<ActionButtons
					primaryLabel={ __( 'Connect to Claude' ) }
					primaryHref={ config< string >( 'claude_connector_directory_url' ) }
					primaryOnClick={ () =>
						dispatch(
							recordTracksEvent( 'calypso_account_social_connector_connect_click', {
								social_account_type: 'claude',
							} )
						)
					}
					tertiaryLabel={ __( 'Skip for now' ) }
					tertiaryHref="/"
					tertiaryOnClick={ () =>
						dispatch(
							recordTracksEvent( 'calypso_account_social_connector_skip_click', {
								social_account_type: 'claude',
							} )
						)
					}
				/>
			</VStack>
		</ScreenLayout>
	);
}
