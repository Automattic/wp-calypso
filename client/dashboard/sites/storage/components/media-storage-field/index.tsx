import { siteMediaStorageQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { IneligibleIndicator } from '../../../../components/ineligible-indicator';
import { TextBlur } from '../../../../components/text-blur';
import { getStorageUsagePercent } from '../../utils';
import type { Site } from '@automattic/api-core';

export function MediaStorage( { site }: { site?: Site } ) {
	const { ref, inView } = useInView( {
		triggerOnce: true,
		fallbackInView: true,
	} );

	const { data: mediaStorage, isLoading } = useQuery( {
		...siteMediaStorageQuery( site?.ID ?? 0 ),
		enabled: !! site?.ID && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return '100%';
		}

		if ( ! mediaStorage ) {
			return <IneligibleIndicator />;
		}

		return `${ getStorageUsagePercent( mediaStorage ) }%`;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}
