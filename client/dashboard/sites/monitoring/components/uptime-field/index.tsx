import { JetpackModules } from '@automattic/api-core';
import { siteUptimeQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { IneligibleIndicator } from '../../../../components/ineligible-indicator';
import { TextBlur } from '../../../../components/text-blur';
import { hasJetpackModule } from '../../../../utils/site-features';
import type { Site } from '@automattic/api-core';

export function Uptime( { site }: { site?: Site } ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isEligible = site && hasJetpackModule( site, JetpackModules.MONITOR );

	const { data: uptime, isLoading } = useQuery( {
		...siteUptimeQuery( site?.ID ?? 0, 'week' ),
		enabled: !! site?.ID && isEligible && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return '100%';
		}

		if ( ! isEligible ) {
			return <IneligibleIndicator />;
		}

		return uptime ? `${ uptime }%` : <IneligibleIndicator />;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}
