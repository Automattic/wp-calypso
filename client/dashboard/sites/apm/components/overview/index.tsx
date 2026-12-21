import { Stack } from '@wordpress/ui';
import ChartSlot from './chart-slot';
import SlowRequestsList from './slow-requests-list';
import type { MergedAggregate } from '../../utils/aggregate';

export default function Overview( {
	merged,
	siteSlug,
}: {
	merged: MergedAggregate;
	siteSlug: string;
} ) {
	return (
		<Stack direction="column" gap="xl">
			<ChartSlot timeseries={ merged.timeseries } summary={ merged.summary } />
			<SlowRequestsList routes={ merged.slowest.routes } siteSlug={ siteSlug } />
		</Stack>
	);
}
