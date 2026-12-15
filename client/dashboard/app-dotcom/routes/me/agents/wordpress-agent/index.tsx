import config from '@automattic/calypso-config';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMcpTracksAudienceProps } from '../../../../../../me/mcp/tracks';
import WordPressAgentEmail from '../../../../../account/wordpress-agent/components/wordpress-agent-email';
import WordPressAgentSlack from '../../../../../account/wordpress-agent/components/wordpress-agent-slack';
import WordPressAgentTelegram from '../../../../../account/wordpress-agent/components/wordpress-agent-telegram';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { useConsumeSearchParams } from '../../../../../app/hooks/use-consume-search-params';
import ComponentViewTracker from '../../../../../components/component-view-tracker';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

import './style.scss';

export default function AgentsWordPressAgentScreen() {
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const { pair_token, slack, telegram_id, token, ts, bot } = useConsumeSearchParams( [
		'pair_token',
		'slack',
		'telegram_id',
		'token',
		'ts',
		'bot',
	] );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'WordPress Agent' ) }
					description={ __(
						'WordPress Agent helps you manage your site, create content, and monitor performance. Choose how you want to reach your agents.'
					) }
					prefix={ <Breadcrumbs length={ 2 } /> }
				/>
			}
		>
			<ComponentViewTracker
				eventName="calypso_dashboard_wordpress_agent_connections_view"
				properties={ tracksAudienceProps }
			/>
			<Stack direction="column" gap="2xl">
				<WordPressAgentEmail />
				{ config.isEnabled( 'dolly/telegram' ) && (
					<WordPressAgentTelegram
						telegramId={ telegram_id }
						token={ token }
						timestamp={ ts }
						bot={ bot }
					/>
				) }
				{ config.isEnabled( 'wordpress-agent-slack' ) && (
					<WordPressAgentSlack pairToken={ pair_token } slackStatus={ slack } />
				) }
			</Stack>
		</PageLayout>
	);
}
