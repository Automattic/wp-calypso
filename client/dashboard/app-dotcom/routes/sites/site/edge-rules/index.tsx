import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery, siteEdgeRulesQuery } from '@automattic/api-queries';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { cloud } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { Fragment } from 'react';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { Card, CardBody, CardDivider, CardHeader } from '../../../../../components/card';
import EmptyState from '../../../../../components/empty-state';
import { Heading } from '../../../../../components/heading';
import { Notice } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { Text } from '../../../../../components/text';
import { UnreleasedBadge } from '../../../../../components/unreleased-badge';
import RuleItem from '../../../../../sites/edge-rules/components/rule-item';
import RulesSkeleton from '../../../../../sites/edge-rules/components/rules-skeleton';
import EdgeRulesTroubleshooting from '../../../../../sites/edge-rules/components/troubleshooting';
import {
	getPhaseDescription,
	getRunOrderLabel,
	groupRulesByPhase,
	hasRunningRule,
} from '../../../../../sites/edge-rules/utils/phases';
import HostingFeatureGatedWithCallout from '../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';
import { toError } from '../../../../../utils/to-error';
import type { EdgeRule, EdgeRuleDesiredState, Site } from '@automattic/api-core';

const TITLE = () => __( 'Edge rules' );
const DESCRIPTION = () =>
	__( 'Redirect, block, cache and change requests at the edge, before they reach your site.' );

function hasEditableRule( rules: EdgeRule[], state: EdgeRuleDesiredState ) {
	return rules.some( ( rule ) => rule.editable && rule.desired_state === state );
}

function EdgeRulesList( { site }: { site: Site } ) {
	const { data, isLoading, error } = useQuery( siteEdgeRulesQuery( site.ID ) );
	const rules = data?.rules ?? [];
	const quota = data?.quota?.site;
	const isQuotaFull = !! quota && quota.used >= quota.limit;
	const groups = groupRulesByPhase( rules );
	const runningPhases = groups.filter( hasRunningRule ).map( ( group ) => group.phase );
	const navigate = useNavigate();

	const addRuleButton = (
		<Button
			variant="primary"
			disabled={ isLoading || !! error || isQuotaFull }
			accessibleWhenDisabled
			aria-describedby={ isQuotaFull ? 'edge-rules-quota' : undefined }
			onClick={ () => navigate( { to: `/sites/${ site.slug }/edge-rules/add` } ) }
			__next40pxDefaultSize
		>
			{ __( 'Add rule' ) }
		</Button>
	);

	const renderRules = () => {
		if ( isLoading ) {
			return <RulesSkeleton />;
		}

		if ( error ) {
			return (
				<Notice variant="error" title={ __( 'We couldn’t load your edge rules.' ) }>
					{ toError( error ).message }
				</Notice>
			);
		}

		if ( groups.length === 0 ) {
			return (
				<EmptyState.Wrapper isCompact>
					<EmptyState.Header>
						<EmptyState.Title>{ __( 'Your site has no edge rules yet.' ) }</EmptyState.Title>
						<EmptyState.Description>
							{ __( 'Start from a popular rule, or build your own.' ) }
						</EmptyState.Description>
					</EmptyState.Header>
					{ addRuleButton }
				</EmptyState.Wrapper>
			);
		}

		return groups.map( ( group ) => (
			<Card key={ group.phase }>
				<CardHeader>
					<Stack direction="column" gap="xs">
						<Stack gap="sm" align="center" justify="flex-start">
							<Heading level={ 2 } variant="heading-lg">
								{ group.label }
							</Heading>
							{ runningPhases.includes( group.phase ) && (
								<Badge intent="none">
									{ getRunOrderLabel( runningPhases.indexOf( group.phase ) + 1 ) }
								</Badge>
							) }
						</Stack>
						<Text tone="muted">{ getPhaseDescription( group.phase ) }</Text>
					</Stack>
				</CardHeader>
				<CardBody>
					<Stack direction="column" gap="lg">
						{ group.rules.map( ( rule, index ) => (
							<Fragment key={ rule.atomic_edge_rule_id }>
								{ index > 0 && <CardDivider /> }
								<RuleItem siteId={ site.ID } siteSlug={ site.slug } rule={ rule } />
							</Fragment>
						) ) }
					</Stack>
				</CardBody>
			</Card>
		) );
	};

	return (
		<PageLayout
			header={
				<PageHeader
					title={
						<Stack gap="sm" align="center" justify="flex-start" render={ <span /> }>
							<span>{ TITLE() }</span>
							<UnreleasedBadge />
						</Stack>
					}
					description={ DESCRIPTION() }
					actions={
						<Stack gap="lg" align="center" justify="flex-end">
							{ quota && (
								<Text id="edge-rules-quota" tone="muted">
									{ sprintf(
										/* translators: %1$d: number of rules the site has, %2$d: the most rules it can have */
										__( 'Rules used: %1$d of %2$d' ),
										quota.used,
										quota.limit
									) }
								</Text>
							) }
							{ addRuleButton }
						</Stack>
					}
				/>
			}
		>
			{ ! isLoading && <PerformanceTrackerStop /> }
			{ renderRules() }
			<EdgeRulesTroubleshooting
				siteId={ site.ID }
				canSuspend={ ! data || hasEditableRule( rules, 'enabled' ) }
				canRestore={ ! data || hasEditableRule( rules, 'suspended' ) }
			/>
		</PageLayout>
	);
}

export default function SiteEdgeRulesScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	return (
		<HostingFeatureGatedWithCallout
			site={ site }
			fullPage
			title={ TITLE() }
			feature={ HostingFeatures.EDGE_RULES }
			upsellId="site-edge-rules"
			upsellIcon={ cloud }
			upsellTitle={ __( 'Control traffic at the edge' ) }
			upsellDescription={ __(
				'Redirect old links, keep bots and countries out, let trusted services in and fine-tune caching, before requests reach your site.'
			) }
		>
			<EdgeRulesList site={ site } />
		</HostingFeatureGatedWithCallout>
	);
}
