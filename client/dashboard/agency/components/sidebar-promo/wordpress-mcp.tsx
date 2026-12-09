import { localizeUrl } from '@automattic/i18n-utils';
import { __ } from '@wordpress/i18n';
import { Icon, wordpress } from '@wordpress/icons';
import { useCallback } from 'react';
import SidebarPromoCard from './sidebar-promo-card';
import type { SidebarPromoTone } from './sidebar-promo-card';
import type { RecordTracksEvent } from '../../tiers/types';

import './wordpress-mcp.scss';

export const WORDPRESS_MCP_SETUP_URL = 'https://my.wordpress.com/me/preferences/mcp';

/**
 * The WordPress MCP promo, shown in the sidebar on the Sites pages to encourage
 * agencies to manage their sites with AI. Temporary: when it's done, delete this
 * file and its stylesheet, and drop it from `SidebarPromo`.
 */
export default function WordPressMcpSidebarPromo( {
	tone,
	recordTracksEvent,
}: {
	tone?: SidebarPromoTone;
	recordTracksEvent: RecordTracksEvent;
} ) {
	const onView = useCallback(
		() => recordTracksEvent( 'calypso_a4a_wordpress_mcp_promo_view', { placement: 'sidebar' } ),
		[ recordTracksEvent ]
	);

	return (
		<SidebarPromoCard
			id="wordpress-mcp"
			className="is-wordpress-mcp"
			tone={ tone }
			icon={ <Icon icon={ wordpress } size={ 20 } /> }
			title={ __( 'WordPress MCP' ) }
			badge={ __( 'Free' ) }
			description={ __(
				'Manage all of your client sites with AI. Connect Claude or ChatGPT in minutes.'
			) }
			cta={ { label: __( 'Set up now' ), href: localizeUrl( WORDPRESS_MCP_SETUP_URL ) } }
			onView={ onView }
			onClick={ () =>
				recordTracksEvent( 'calypso_a4a_wordpress_mcp_promo_click', { placement: 'sidebar' } )
			}
		/>
	);
}
