import { domainsQuery } from '@automattic/api-queries';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { Text } from '../../../../components/text';
import { useSiteLaunch } from '../../../site-launch/hooks/use-site-launch';
import type { Site } from '@automattic/api-core';

export function PlanPreview( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const launch = useSiteLaunch( site, {
		tracksContext: 'sites-list-preview',
		hideFreePlan: true,
		domainsOptions: { ...domainsQuery(), enabled: false },
		recordTracksEvent,
	} );

	return (
		<Text>
			<Link
				href={ launch.href }
				onClick={ () => {
					recordTracksEvent( 'calypso_dashboard_sites_plan_preview_click', {
						surface: 'dashboard-sites-list',
					} );
					launch.onClick();
				} }
			>
				{ __( 'Choose a plan' ) }
			</Link>
		</Text>
	);
}
