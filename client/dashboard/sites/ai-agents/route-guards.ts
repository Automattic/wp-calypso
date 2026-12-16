import {
	bigSkyPluginQuery,
	userSettingsQuery,
	sitePostByEmailSettingsQuery,
	siteBySlugQuery,
	queryClient,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { redirectAsNotAllowed, redirectIfTwoStepReauthRequired } from '../../app/router/redirect';
import { ensureFreePlanTrialOfferData } from '../free-plan-trial/utils/ensure-free-plan-trial-offer-data';

/**
 * Sends a visit to a site's AI agent settings back to the site's Settings while they're turned off, and asks for two-step reauthentication on entry.
 */
export async function guardSiteAIAgentsRoute(
	{ cause, params: { siteSlug } }: { cause: string; params: { siteSlug: string } },
	{ needsConnectedAgents = false }: { needsConnectedAgents?: boolean } = {}
) {
	if ( cause === 'preload' ) {
		return;
	}

	if (
		! isEnabled( 'wordpress-ai-tools' ) ||
		( needsConnectedAgents && ! isEnabled( 'mcp-settings' ) )
	) {
		throw redirectAsNotAllowed( { to: '/sites/$siteSlug/settings', params: { siteSlug } } );
	}

	if ( cause === 'enter' ) {
		await redirectIfTwoStepReauthRequired();
	}
}

/**
 * Loads what a site's AI agent settings screens need: the site, its WordPress Agent status and the user's agent settings.
 */
export async function loadSiteAIAgentsRoute( {
	params: { siteSlug },
}: {
	params: { siteSlug: string };
} ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	const pluginStatus = await queryClient.ensureQueryData( bigSkyPluginQuery( site.ID ) );

	if ( pluginStatus?.available ) {
		queryClient.prefetchQuery( sitePostByEmailSettingsQuery( site ) );
	}

	await Promise.all( [
		queryClient.ensureQueryData( userSettingsQuery() ),
		! pluginStatus?.available && ensureFreePlanTrialOfferData( site ),
	] );
}
