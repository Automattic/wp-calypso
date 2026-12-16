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
} from '../../../../../app/router/redirect';
import { ensureFreePlanTrialOfferData } from '../../../../../sites/free-plan-trial/utils/ensure-free-plan-trial-offer-data';
import { siteRoute } from '../route';

export const siteAIAgentsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	head: () => ( {
		meta: [
			{
				title: __( 'AI agents' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'ai-agents',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		if ( ! isEnabled( 'wordpress-ai-tools' ) ) {
			throw redirectAsNotAllowed( { to: siteRoute.fullPath, params: { siteSlug } } );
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

		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			! pluginStatus?.available && ensureFreePlanTrialOfferData( site ),
		] );
	},
} );

export const siteAIAgentsIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-ai-agents-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

/**
 * Redirects a connected-agent screen to the site's AI agents hub while those settings are turned off.
 */
export function redirectSiteAIAgentsSubpageToHub( {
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
			to: siteAIAgentsIndexRoute.fullPath,
			params: { siteSlug },
		} );
	}
}
