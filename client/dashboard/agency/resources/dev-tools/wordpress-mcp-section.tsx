import { agencyQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useCallback, useEffect, useRef } from 'react';
import DevToolSection from './dev-tool-section';
import WordPressMcpIllustration from './wordpress-mcp-illustration';

const MCP_SETTINGS_URL = 'https://my.wordpress.com/me/preferences/mcp';
const MCP_SETTINGS_SOURCE = 'a4a-dev-tools';

interface WordPressMcpDevToolSectionProps {
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
}

/**
 * Static card on the Developer tools page that points agencies to their WordPress.com MCP settings.
 */
export default function WordPressMcpDevToolSection( {
	recordTracksEvent,
}: WordPressMcpDevToolSectionProps ) {
	const { data: agency } = useQuery( agencyQuery() );
	const agencyId = agency?.id;

	const recordedView = useRef( false );
	useEffect( () => {
		// Wait for the agency so the impression always carries its ID.
		if ( ! agencyId || recordedView.current ) {
			return;
		}
		recordedView.current = true;
		recordTracksEvent( 'calypso_a4a_dev_tools_wordpress_mcp_view', { agency_id: agencyId } );
	}, [ agencyId, recordTracksEvent ] );

	const onClick = useCallback(
		() => recordTracksEvent( 'calypso_a4a_dev_tools_wordpress_mcp_click', { agency_id: agencyId } ),
		[ agencyId, recordTracksEvent ]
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
				onClick,
			} }
			media={ <WordPressMcpIllustration /> }
		/>
	);
}
