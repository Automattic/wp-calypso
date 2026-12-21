import { HostingFeatures } from '@automattic/api-core';
import { sitePHPVersionQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { IneligibleIndicator } from '../../../../components/ineligible-indicator';
import { TextBlur } from '../../../../components/text-blur';
import { hasHostingFeature } from '../../../../utils/site-features';
import { canViewPHPVersion } from '../../utils';
import type { Site } from '@automattic/api-core';

export function PHPVersion( { site }: { site: Site } ) {
	if ( ! canViewPHPVersion( site ) ) {
		return <IneligibleIndicator />;
	}

	if ( ! hasHostingFeature( site, HostingFeatures.PHP ) ) {
		return <>{ site.options?.php_version }</>;
	}

	return <HostingPHPVersion siteId={ site.ID } />;
}

function HostingPHPVersion( { siteId }: { siteId: number } ) {
	const { ref, inView } = useInView( {
		triggerOnce: true,
		fallbackInView: true,
	} );

	const { data, isLoading } = useQuery( {
		...sitePHPVersionQuery( siteId ),
		enabled: inView,
	} );

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isLoading }>{ isLoading ? 'X.Y' : data }</TextBlur>
		</span>
	);
}
