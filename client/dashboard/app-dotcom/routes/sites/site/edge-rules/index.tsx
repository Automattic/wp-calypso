import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery, siteEdgeRulesQuery } from '@automattic/api-queries';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalHeading as Heading,
	__experimentalVStack as VStack,
	Spinner,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { cloud } from '@wordpress/icons';
import { Fragment } from 'react';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { Card, CardBody, CardDivider, CardHeader } from '../../../../../components/card';
import { Notice } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { Text } from '../../../../../components/text';
import { UnreleasedBadge } from '../../../../../components/unreleased-badge';
import RuleItem from '../../../../../sites/edge-rules/components/rule-item';
import EdgeRulesTroubleshooting from '../../../../../sites/edge-rules/components/troubleshooting';
import {
	getPhaseDescription,
	groupRulesByPhase,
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
	const navigate = useNavigate();

	const renderRules = () => {
		if ( isLoading ) {
			return (
				<Card>
					<CardBody>
						<Spinner />
					</CardBody>
				</Card>
			);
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
				<Card>
					<CardBody>
						<Text variant="muted">{ __( 'Your site has no edge rules yet.' ) }</Text>
					</CardBody>
				</Card>
			);
		}

		return groups.map( ( group ) => (
			<Card key={ group.phase }>
				<CardHeader>
					<VStack spacing={ 1 }>
						<Heading level={ 2 } size={ 15 } weight={ 500 }>
							{ group.label }
						</Heading>
						<Text variant="muted">{ getPhaseDescription( group.phase ) }</Text>
					</VStack>
				</CardHeader>
				<CardBody>
					<VStack spacing={ 4 }>
						{ group.rules.map( ( rule, index ) => (
							<Fragment key={ rule.atomic_edge_rule_id }>
								{ index > 0 && <CardDivider /> }
								<RuleItem siteId={ site.ID } siteSlug={ site.slug } rule={ rule } />
							</Fragment>
						) ) }
					</VStack>
				</CardBody>
			</Card>
		) );
	};

	return (
		<PageLayout
			header={
				<PageHeader
					title={
						<HStack as="span" spacing={ 2 } justify="flex-start" expanded={ false }>
							<span>{ TITLE() }</span>
							<UnreleasedBadge />
						</HStack>
					}
					description={ DESCRIPTION() }
					actions={
						<HStack spacing={ 4 } justify="flex-end" expanded={ false }>
							{ quota && (
								<Text id="edge-rules-quota" variant="muted">
									{ sprintf(
										/* translators: %1$d: number of rules the site has, %2$d: the most rules it can have */
										__( 'Rules used: %1$d of %2$d' ),
										quota.used,
										quota.limit
									) }
								</Text>
							) }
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
						</HStack>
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
