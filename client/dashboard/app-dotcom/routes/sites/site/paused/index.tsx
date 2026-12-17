import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import PausedPreviewOverview from '../../../../../sites/components/paused-preview-overview';
import './style.scss';

/** Prototype: the page WordPress.com would serve at the address of a paused preview site. */
export default function SitePausedScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	return (
		<VStack className="site-paused" alignment="center" justify="center">
			<PausedPreviewOverview site={ site } />
		</VStack>
	);
}
