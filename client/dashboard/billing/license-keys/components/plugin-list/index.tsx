import { siteJetpackKeysQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import ClipboardInputControl from '../../../../components/clipboard-input-control';
import type { Purchase } from '@automattic/api-core';

function getPluginLabel( pluginSlug: string ) {
	switch ( pluginSlug ) {
		case 'vaultpress':
			return __( 'Backups and security scanning API key' );
		case 'akismet':
			return __( 'Akismet Anti-spam API key' );
		default:
			return pluginSlug;
	}
}

export function PluginList( { purchase }: { purchase: Purchase } ) {
	const { data: pluginList } = useQuery( siteJetpackKeysQuery( purchase.blog_id ) );
	if ( ! pluginList?.length ) {
		return null;
	}
	return (
		<div>
			{ pluginList.map( ( plugin ) => {
				return (
					<div key={ plugin.slug }>
						<ClipboardInputControl
							label={ getPluginLabel( plugin.slug ) }
							value={ plugin.key }
							readOnly
							__next40pxDefaultSize
						/>
					</div>
				);
			} ) }
		</div>
	);
}
