import { __ } from '@wordpress/i18n';
import SlowList, { type SlowListItem } from '../slow-list';
import type { MergedAggregate, MergedDbQuery } from '../../utils/aggregate';

function toItems( queries: MergedDbQuery[] ): SlowListItem[] {
	return queries.map( ( query ) => ( {
		id: query.id,
		label: query.fingerprint,
		avg_ms: query.avg_ms,
		max_ms: query.max_ms,
	} ) );
}

export default function Database( { merged }: { merged: MergedAggregate } ) {
	return (
		<SlowList
			title={ __( 'Slowest queries' ) }
			avgDescription={ __( 'Average time spent on each query in the selected period.' ) }
			maxDescription={ __( 'Longest time recorded for each query in the selected period.' ) }
			items={ toItems( merged.slowest.db_queries ) }
		/>
	);
}
