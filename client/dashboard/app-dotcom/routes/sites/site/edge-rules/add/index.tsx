import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { cloud } from '@wordpress/icons';
import RuleWizard from '../../../../../../sites/edge-rules/components/rule-wizard';
import HostingFeatureGatedWithCallout from '../../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';

export default function SiteEdgeRulesAddScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	return (
		<HostingFeatureGatedWithCallout
			site={ site }
			fullPage
			title={ __( 'Add edge rule' ) }
			feature={ HostingFeatures.EDGE_RULES }
			upsellId="site-edge-rules"
			upsellIcon={ cloud }
			upsellTitle={ __( 'Control traffic at the edge' ) }
			upsellDescription={ __(
				'Redirect old links, keep bots and countries out, let trusted services in and fine-tune caching, before requests reach your site.'
			) }
		>
			<RuleWizard site={ site } />
		</HostingFeatureGatedWithCallout>
	);
}
