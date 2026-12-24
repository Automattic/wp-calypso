import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useCallback } from 'react';
import { useRecordViewOnce } from '../../../hooks/use-record-view-once';
import DevToolSection from '../dev-tool-section';
import WordPressMcpIllustration from './wordpress-mcp-illustration';
import type { RecordTracksEvent } from '../../../tiers/types';

const MCP_SETTINGS_URL = 'https://my.wordpress.com/me/preferences/mcp';
const MCP_SETTINGS_SOURCE = 'a4a-dev-tools';

/**
 * Static card on the Developer tools page that points agencies to their WordPress.com MCP settings.
 */
export default function WordPressMcpDevToolSection( {
	recordTracksEvent,
}: {
	recordTracksEvent: RecordTracksEvent;
} ) {
	useRecordViewOnce(
		'wordpress-mcp-dev-tools',
		useCallback(
			() => recordTracksEvent( 'calypso_a4a_dev_tools_wordpress_mcp_view' ),
			[ recordTracksEvent ]
		)
	);

	return (
		<DevToolSection
			name={ __( 'WordPress MCP' ) }
			badge={ __( 'Build & Manage' ) }
			tagline={ __( 'Build and manage client sites with your AI agent' ) }
			description={ __(
				'Connect Claude, ChatGPT, Cursor, or any MCP client to your WordPress.com account. Ask your agent to mock up new sites, improve search visibility, keep plugins up to date, and report on site health for every client.'
			) }
			features={ [
				__( 'Explore new site ideas with AI for free' ),
				__( 'Improve SEO and AI search results with skills' ),
				__( 'Find outdated plugins across all your sites' ),
				__( 'Check PHP error logs and uptime after updates' ),
				__( 'Send clients regular site health reports' ),
			] }
			cta={ {
				label: __( 'Connect your AI agent' ),
				href: addQueryArgs( MCP_SETTINGS_URL, { utm_source: MCP_SETTINGS_SOURCE } ),
				onClick: () => recordTracksEvent( 'calypso_a4a_dev_tools_wordpress_mcp_click' ),
			} }
			media={ <WordPressMcpIllustration /> }
		/>
	);
}
