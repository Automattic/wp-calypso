import {
	bigSkyPluginQuery,
	userSettingsQuery,
	sitePostByEmailSettingsQuery,
	siteBySlugQuery,
	queryClient,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	dashboardRedirect,
	redirectAsNotAllowed,
	redirectIfTwoStepReauthRequired,
} from '../../../../../../app/router/redirect';
import { ensureAgentDiscoveryData } from '../../../../../../sites/ai-tools/utils';
import { ensureFreePlanTrialOfferData } from '../../../../../../sites/free-plan-trial/utils/ensure-free-plan-trial-offer-data';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsAIToolsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	head: () => ( {
		meta: [
			{
				title: __( 'AI tools' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'ai-tools',
	beforeLoad: async ( { cause, params: { siteSlug }, context } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		if ( ! isEnabled( 'wordpress-ai-tools' ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}

		if ( cause === 'enter' ) {
			await redirectIfTwoStepReauthRequired();
		}

		// Settles the agent discovery experiment so the agent's callout never replaces the upgrade one.
		// Here, not in the loader, which also runs for a preload: that would assign a user who only
		// hovered a link to this page.
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await ensureAgentDiscoveryData( site, context.config.supports.agentDiscovery );
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const pluginStatus = await queryClient.ensureQueryData( bigSkyPluginQuery( site.ID ) );

		if ( pluginStatus?.available ) {
			queryClient.prefetchQuery( sitePostByEmailSettingsQuery( site ) );
		}

		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			! pluginStatus?.available && ensureFreePlanTrialOfferData( site ),
		] );
	},
} );

export const siteSettingsAIToolsIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsAIToolsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export function redirectSiteAiToolsSubpageToHub( {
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
			to: siteSettingsAIToolsIndexRoute.fullPath,
			params: { siteSlug },
		} );
	}
}
