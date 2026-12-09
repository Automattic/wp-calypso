import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Link as UILink } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import ComponentViewTracker from '../../../../components/component-view-tracker';
import { wpcomLink } from '../../../../utils/link';
import { useAiLaunchpad } from '../../../hooks/use-ai-launchpad';
import { useSiteIsPreview } from '../../../hooks/use-site-is-preview';
import { getVisibilityLabels } from '../../../visibility/utils';
import type { SiteBlockingStatus, SiteVisibility } from '../../../../types';
import type { Site } from '@automattic/api-core';

function SiteLaunchNag( { site }: { site: Site } ) {
	const { ID: siteId, slug: siteSlug } = site;
	const { recordTracksEvent } = useAnalytics();
	const { isCompleted, isNoGuidance, setupUrl } = useAiLaunchpad( siteSlug );
	// A preview has nothing to set up: it is finished by buying it (see the plan column).
	const { isPreview } = useSiteIsPreview( site );

	if ( isCompleted || isNoGuidance || isPreview ) {
		return null;
	}

	const href = setupUrl ?? wpcomLink( `/home/${ siteSlug }` );

	// TODO: We have to fix the obscured focus ring issue as the dataview's field value container
	// uses `overflow:hidden` to prevent any of the fields from overflowing.
	return (
		<>
			<ComponentViewTracker
				eventName="calypso_dashboard_sites_site_launch_nag_impression"
				properties={ { site_id: siteId } }
			/>
			<UILink
				openInNewTab
				href={ href }
				onClick={ () => {
					recordTracksEvent( 'calypso_dashboard_sites_site_launch_nag_click', {
						site_id: siteId,
					} );
				} }
			>
				{ __( 'Finish setup' ) }
			</UILink>
		</>
	);
}

export function Visibility( {
	site,
	visibility,
	status,
	isLaunched,
}: {
	site: Site;
	visibility: SiteVisibility;
	status: SiteBlockingStatus;
	isLaunched?: boolean;
} ) {
	const visibilityLabels = getVisibilityLabels();
	return (
		<VStack spacing={ 1 }>
			<span>{ visibilityLabels[ visibility ] }</span>
			{ /* We don't want to show LaunchNag if there is any pending status. */ }
			{ ! status && ! isLaunched && <SiteLaunchNag site={ site } /> }
		</VStack>
	);
}
