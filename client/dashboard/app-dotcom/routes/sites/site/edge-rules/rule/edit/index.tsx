import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery, siteEdgeRulesQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { cloud } from '@wordpress/icons';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { Notice } from '../../../../../../../components/notice';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import RuleWizard from '../../../../../../../sites/edge-rules/components/rule-wizard';
import { canEditInWizard } from '../../../../../../../sites/edge-rules/utils/rule-form';
import HostingFeatureGatedWithCallout from '../../../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';
import type { EdgeRule, Site } from '@automattic/api-core';

function getCannotEditReason( rule?: EdgeRule ) {
	if ( ! rule ) {
		return __( 'We couldn’t find this rule. It may have been deleted.' );
	}
	if ( ! rule.editable ) {
		return __( 'This rule is managed by WordPress.com and can’t be edited.' );
	}
	if ( rule.edge_state === 'invalid' ) {
		return __( 'This rule is invalid and can’t be edited. Delete it and add a new one instead.' );
	}
	if ( ! canEditInWizard( rule ) ) {
		return __( 'This rule can’t be edited here yet.' );
	}
	return null;
}

function EditRule( { site, ruleId }: { site: Site; ruleId: number } ) {
	const { data } = useSuspenseQuery( siteEdgeRulesQuery( site.ID ) );
	const rule = data.rules.find( ( item ) => item.atomic_edge_rule_id === ruleId );

	const reason = getCannotEditReason( rule );
	if ( ! rule || reason ) {
		return (
			<PageLayout
				header={
					<PageHeader prefix={ <Breadcrumbs length={ 2 } /> } title={ __( 'Edit edge rule' ) } />
				}
				notices={ <Notice variant="error">{ reason }</Notice> }
			/>
		);
	}

	return <RuleWizard key={ rule.atomic_edge_rule_id } site={ site } rule={ rule } />;
}

export default function SiteEdgeRulesEditScreen( {
	siteSlug,
	ruleId,
}: {
	siteSlug: string;
	ruleId: number;
} ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	return (
		<HostingFeatureGatedWithCallout
			site={ site }
			fullPage
			title={ __( 'Edit edge rule' ) }
			feature={ HostingFeatures.EDGE_RULES }
			upsellId="site-edge-rules"
			upsellIcon={ cloud }
			upsellTitle={ __( 'Control traffic at the edge' ) }
			upsellDescription={ __(
				'Redirect old links, keep bots and countries out, let trusted services in and fine-tune caching, before requests reach your site.'
			) }
		>
			<EditRule site={ site } ruleId={ ruleId } />
		</HostingFeatureGatedWithCallout>
	);
}
