import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { Text } from '../../../../components/text';
import { useSiteIsPreview } from '../../../../hooks/use-site-is-preview';
import { getPreviewBuyUrl } from '../../../utils/wow-funnel';
import type { Site } from '@automattic/api-core';

export function PlanPreview( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const { launchUrl } = useSiteIsPreview( site );

	return (
		<Text>
			<Link
				openInNewTab
				href={ getPreviewBuyUrl( site, launchUrl ) }
				onClick={ () =>
					recordTracksEvent( 'calypso_dashboard_sites_plan_preview_click', {
						surface: 'dashboard-sites-list',
					} )
				}
			>
				{ __( 'Choose a plan' ) }
			</Link>
		</Text>
	);
}
