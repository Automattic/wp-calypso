import {
	bigSkyPluginQuery,
	queryClient,
	siteBySlugQuery,
	sitePostByEmailSettingsQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	dashboardRedirect,
	redirectAsNotAllowed,
	redirectIfTwoStepReauthRequired,
} from '../../../../../../app/router/redirect';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsAIToolsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	head: () => ( { meta: [ { title: __( 'AI tools' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'ai-tools',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		if ( ! isEnabled( 'wordpress-ai-tools' ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}

		if ( cause === 'enter' ) {
			await redirectIfTwoStepReauthRequired();
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const pluginStatus = await queryClient.ensureQueryData( bigSkyPluginQuery( site.ID ) );

		if ( pluginStatus?.available ) {
			queryClient.prefetchQuery( sitePostByEmailSettingsQuery( site ) );
		}

		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} );

export const agencySiteSettingsAIToolsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/ai-tools' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-ai-tools-index' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

export function redirectAgencySiteAiToolsSubpageToHub( {
	cause,
	params: { siteSlug },
}: {
	cause: string;
	params: { siteSlug: string };
} ) {
	if ( cause === 'preload' ) {
		return;
	}
	if ( ! isEnabled( 'mcp-settings' ) ) {
		throw dashboardRedirect( {
			to: agencySiteSettingsAIToolsIndexRoute.fullPath,
			params: { siteSlug },
		} );
	}
}
