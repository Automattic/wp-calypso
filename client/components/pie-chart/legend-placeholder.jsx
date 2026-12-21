import { maxBy } from '@automattic/js-utils';
import { LegendItemPlaceholder } from 'calypso/components/legend-item';

function getLongestName( dataSeriesInfo ) {
	return maxBy( dataSeriesInfo, ( d ) => d?.name?.length )?.name ?? '';
}

function PieChartLegendPlaceholder( { dataSeriesInfo } ) {
	const longestName = getLongestName( dataSeriesInfo );

	return (
		<div className="pie-chart__placeholder-legend">
			{ dataSeriesInfo.map( ( datumInfo ) => {
				return (
					<LegendItemPlaceholder
						key={ datumInfo.name }
						name={ longestName }
						description={ datumInfo.description }
					/>
				);
			} ) }
		</div>
	);
}

export default PieChartLegendPlaceholder;
