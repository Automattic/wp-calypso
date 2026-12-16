import { Stack } from '@wordpress/ui';
import { useEffect } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { ThreatDescription } from '../threat-description';
import { ThreatsDetailCard } from '../threats-detail-card';
import type { Threat, Site } from '@automattic/api-core';
import type { RenderModalProps } from '@wordpress/dataviews';

interface ViewDetailsModalProps extends RenderModalProps< Threat > {
	site: Site;
}

export function ViewDetailsModal( { items, site }: ViewDetailsModalProps ) {
	const { recordTracksEvent } = useAnalytics();

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_scan_view_details_modal_open' );
	}, [ recordTracksEvent ] );

	return (
		<Stack direction="column" gap="lg">
			<ThreatsDetailCard threats={ items } />
			<ThreatDescription threat={ items[ 0 ] } site={ site } />
		</Stack>
	);
}
