import { JetpackModules } from '@automattic/api-core';
import { siteEngagementStatsQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { IneligibleIndicator } from '../../../../components/ineligible-indicator';
import { TextBlur } from '../../../../components/text-blur';
import { hasJetpackModule } from '../../../../utils/site-features';
import type { Site } from '@automattic/api-core';

export function AsyncEngagementStat( {
	site,
	type,
}: {
	site?: Site;
	type: 'visitors' | 'views' | 'likes';
} ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isEligible =
		! site?.is_deleted && ( ! site?.jetpack || hasJetpackModule( site, JetpackModules.STATS ) );

	const { data: stats, isLoading } = useQuery( {
		...siteEngagementStatsQuery( site?.ID ?? 0 ),
		enabled: !! site?.ID && isEligible && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return '100';
		}

		if ( ! isEligible ) {
			return <IneligibleIndicator />;
		}

		const value = stats?.currentData[ type ];
		return typeof value === 'number' ? formatNumber( value ) : value;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}
