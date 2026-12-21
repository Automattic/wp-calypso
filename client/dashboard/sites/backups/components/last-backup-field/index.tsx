import { HostingFeatures } from '@automattic/api-core';
import { siteLastBackupQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { IneligibleIndicator } from '../../../../components/ineligible-indicator';
import { TextBlur } from '../../../../components/text-blur';
import TimeSince from '../../../../components/time-since';
import { hasHostingFeature } from '../../../../utils/site-features';
import type { Site } from '@automattic/api-core';

export function LastBackup( { site }: { site?: Site } ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isEligible = site && hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE );

	const {
		data: lastBackup,
		isLoading,
		isError,
	} = useQuery( {
		...siteLastBackupQuery( site?.ID ?? 0 ),
		enabled: !! site?.ID && isEligible && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return 'Unknown';
		}

		if ( ! isEligible ) {
			return <IneligibleIndicator />;
		}

		if ( ! lastBackup || isError ) {
			return <IneligibleIndicator />;
		}

		return <TimeSince timestamp={ lastBackup.published } />;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}
