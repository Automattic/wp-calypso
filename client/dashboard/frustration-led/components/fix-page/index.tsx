import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, check, envelope, lock } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import clsx from 'clsx';
import { useEffect } from 'react';
import './style.scss';
import { Card, CardBody, CardHeader } from '../../../components/card';
import Grid from '../../../components/grid';
import PageLayout from '../../../components/page-layout';
import { PriceDisplay } from '../../../components/price-display';
import RouterLink from '../../../components/router-link';
import { Text } from '../../../components/text';
import UpsellCTAButton from '../../../components/upsell-cta-button';
import CoreMetrics from '../../../sites/performance/components/core-metrics';
import { hasHostingFeature } from '../../../utils/site-features';
import { frustrationActions } from '../../store';
import {
	getDeveloperTools,
	getFrustrations,
	getPlanState,
	getRungs,
	PROTOTYPE_PRICES,
} from '../../tools';
import type { SitePerformanceReport } from '@automattic/api-core';

/**
 * Opens the plan-upgrade flow on live wordpress.com. The dashboard-only dev server does not serve
 * the main Calypso app, so `wpcomLink()` would point at `calypso.localhost`, which 404s here. The
 * link is only a link: nothing is bought by opening it.
 */
function upgrade( siteSlug: string ) {
	window.location.href = addQueryArgs( 'https://wordpress.com/setup/plan-upgrade/', { siteSlug } );
}

type PlanId = 'personal' | 'premium' | 'business';

const PLAN_NAMES: Record< PlanId, () => string > = {
	personal: () => __( 'Personal' ),
	premium: () => __( 'Premium' ),
	business: () => __( 'Business' ),
};

/**
 * The ladder of paid plans, lowest first. Storage is 6, 13 and 50 GB, from the plans catalogue.
 * Premium opens the same developer tools as Personal, so a card for it lists the same tools and
 * says what only starts at Business.
 */
const PLAN_LADDER: { id: PlanId; tier: number; storage: () => string }[] = [
	{ id: 'personal', tier: 0, storage: () => __( '6 GB storage' ) },
	{ id: 'premium', tier: 1, storage: () => __( '13 GB storage' ) },
	{ id: 'business', tier: 2, storage: () => __( '50 GB storage' ) },
];

/** The lowest plan tier that opens a tool: Personal for most, Business for the rest. */
function getToolTier( tool: { requirement: string } ) {
	return tool.requirement === 'any' ? 0 : 2;
}

function getPlanTier( slug?: string ) {
	if ( slug?.startsWith( 'personal' ) ) {
		return 0;
	}
	if ( slug?.startsWith( 'value_bundle' ) ) {
		return 1;
	}
	if ( slug?.startsWith( 'business' ) ) {
		return 2;
	}
	return slug?.startsWith( 'ecommerce' ) ? 3 : -1;
}

/**
 * A landing page inside the dashboard, one per problem. The problem is the H1, a line under it
 * says what it costs, a picture shows it, and the page then scrolls into the fix, what the plan
 * includes, and one button. Built from the dashboard's own Callout, Card and Grid. Visiting it is
 * what the bell remembers.
 */
export function FixPage( { siteSlug, problem }: { siteSlug: string; problem: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const frustrations = getFrustrations();
	const frustration = frustrations.find( ( item ) => item.id === problem );
	const state = getPlanState( site );
	// A site that lost its plan is offered the same ladder a free site is.
	const isFree = state !== 'paid';

	useEffect( () => {
		if ( frustration ) {
			frustrationActions.openTool( frustration.id, site.slug, isFree );
		}
	}, [ frustration, site.slug, isFree ] );

	if ( ! frustration ) {
		return null;
	}

	const locked = getDeveloperTools().filter(
		( tool ) => frustration.toolIds.includes( tool.id ) && ! hasHostingFeature( site, tool.feature )
	);
	// The hero leads with the plan that opens what the headline promises.
	const core = locked.filter( ( tool ) =>
		( frustration.coreToolIds ?? frustration.toolIds ).includes( tool.id )
	);
	const rungs = getRungs( core.length ? core : locked, isFree );
	const first = rungs[ 0 ];
	const planLabel = ( plan: PlanId ) => PLAN_NAMES[ plan ]();
	const others = frustrations.filter(
		( item ) => item.id !== frustration.id && ! ( item.freeOnly && state === 'paid' )
	);
	const buy = ( plan: PlanId, isPrimary: boolean ) => (
		<UpsellCTAButton
			variant={ isPrimary ? 'primary' : 'secondary' }
			// No diamond: the plan name and price already say what this is.
			icon={ undefined }
			size="default"
			__next40pxDefaultSize
			text={
				state === 'expired'
					? sprintf(
							/* translators: %s is a plan name */
							__( 'Reactivate with %s' ),
							planLabel( plan )
						)
					: sprintf(
							/* translators: %s is a plan name */
							__( 'Upgrade to %s' ),
							planLabel( plan )
						)
			}
			onClick={ () => upgrade( site.slug ) }
			upsellId={ `site-frustration-fix-page-${ plan }` }
			upsellFeatureId={ frustration.id }
		/>
	);

	if ( ! first ) {
		return null;
	}

	const currentPlan = site.plan?.product_name_short ?? __( 'your plan' );
	const headline =
		state === 'expired'
			? sprintf(
					/* translators: 1: the plan that ended, 2: what that means for the person */
					__( 'Your %1$s plan ended. %2$s' ),
					currentPlan,
					frustration.expiredLine
				)
			: frustration.headline;
	const kicker =
		state === 'expired'
			? __( 'Plan ended' )
			: sprintf(
					/* translators: %s is a plan name */
					__( 'Included with %s' ),
					planLabel( first.plan )
				);
	const preview = getPreview( frustration.id );

	// The plans above the one the site is on, each with what it opens of this problem.
	const currentTier = state === 'paid' ? getPlanTier( site.plan?.product_slug ) : -1;
	// What each plan opens of this problem. A plan includes everything the plans below it do, so the
	// list is cumulative: the tools that need Personal, plus Business's for Business.
	const plans = PLAN_LADDER.filter( ( plan ) => plan.tier > currentTier ).map( ( plan ) => ( {
		...plan,
		fixes: locked.filter( ( tool ) => getToolTier( tool ) <= plan.tier ),
		later: locked.filter( ( tool ) => getToolTier( tool ) > plan.tier ),
	} ) );
	const bestFit =
		plans.find( ( plan ) => plan.fixes.some( ( tool ) => core.includes( tool ) ) )?.id ??
		plans[ 0 ]?.id;

	return (
		<PageLayout>
			<VStack spacing={ 10 }>
				{ /* One panel: the problem, one button, and the tool it is missing. */ }
				<div className="frustration-hero">
					<Grid templateColumns="minmax( 0, 1fr ) minmax( 0, 1.1fr )" gap="3xl" align="stretch">
						<VStack spacing={ 5 } alignment="flex-start" className="frustration-hero__copy">
							<Text variant="muted" size={ 11 } weight={ 500 } upperCase>
								{ kicker }
							</Text>
							<Text as="h1" size={ 56 } lineHeight="60px" weight={ 600 }>
								{ headline }
							</Text>
							<Text variant="muted" size={ 16 } lineHeight="24px">
								{ frustration.subline }
							</Text>
							<HStack spacing={ 4 } justify="flex-start" expanded={ false }>
								{ buy( first.plan, true ) }
								<Text variant="muted">
									{ sprintf(
										/* translators: %d is a price a month */
										__( 'From $%d a month, billed yearly' ),
										PROTOTYPE_PRICES[ first.plan ]
									) }
								</Text>
							</HStack>
						</VStack>

						{ /* The real tool, shown with sample data and switched off. */ }
						<div className="frustration-hero__preview">
							{ preview.kind === 'speed' ? (
								<PreviewBody preview={ preview } />
							) : (
								<Card>
									<CardHeader>
										<Text weight={ 500 }>{ preview.title }</Text>
									</CardHeader>
									<CardBody>
										<PreviewBody preview={ preview } />
									</CardBody>
								</Card>
							) }
						</div>
					</Grid>
				</div>

				{ /* How it gets fixed: three plain columns, no boxes. */ }
				<Grid columns={ 3 } gap="3xl" align="start">
					{ frustration.fixes.map( ( fix, index ) => (
						<VStack key={ fix.title } spacing={ 2 } alignment="flex-start">
							<Text variant="muted" weight={ 600 }>
								{ String( index + 1 ).padStart( 2, '0' ) }
							</Text>
							<Text size={ 15 } weight={ 500 }>
								{ fix.title }
							</Text>
							<Text variant="muted">{ fix.text }</Text>
						</VStack>
					) ) }
				</Grid>

				{ /* The way up: a pricing card per plan above the one the site is on. */ }
				<div className="frustration-plans">
					<VStack spacing={ 6 }>
						<Text as="h2" size={ 24 } lineHeight="28px" weight={ 600 }>
							{ __( 'Choose how far you go' ) }
						</Text>
						<Grid
							templateColumns={ `repeat( ${ plans.length }, minmax( 0, 1fr ) )` }
							gap="xl"
							align="stretch"
						>
							{ plans.map( ( plan, index ) => {
								const isBestFit = plan.id === bestFit;
								const previous = index > 0 ? plans[ index - 1 ] : undefined;
								// Each card lists only what it adds over the plan below it.
								const added = plan.fixes.filter( ( tool ) => ! previous?.fixes.includes( tool ) );
								const below =
									previous?.id ?? PLAN_LADDER.find( ( item ) => item.tier === currentTier )?.id;
								return (
									<Card
										key={ plan.id }
										elevation={ isBestFit ? 5 : 2 }
										className={ clsx( 'frustration-plan-card', {
											'is-best-fit': isBestFit,
										} ) }
									>
										<CardBody>
											<VStack spacing={ 6 } alignment="stretch">
												<VStack spacing={ 3 } alignment="flex-start">
													<HStack spacing={ 3 } justify="flex-start" expanded={ false }>
														<Text size={ 18 } weight={ 600 }>
															{ planLabel( plan.id ) }
														</Text>
														{ isBestFit && (
															<span className="frustration-plan-card__tag">
																{ __( 'Best fit' ) }
															</span>
														) }
													</HStack>
													<VStack spacing={ 0 } alignment="flex-start">
														<PriceDisplay price={ PROTOTYPE_PRICES[ plan.id ] } currency="USD" />
														<Text variant="muted">{ __( 'a month, billed yearly' ) }</Text>
													</VStack>
												</VStack>
												{ buy( plan.id, isBestFit ) }
												<div className="frustration-plan-card__divider" />
												<VStack spacing={ 3 } alignment="flex-start">
													{ below && (
														<Text variant="muted">
															{ sprintf(
																/* translators: %s is the name of the plan below this one */
																__( 'Everything in %s, plus:' ),
																planLabel( below )
															) }
														</Text>
													) }
													{ added.map( ( tool ) => (
														<HStack key={ tool.id } spacing={ 2 } justify="flex-start">
															<Icon icon={ check } />
															<Text>{ tool.name }</Text>
														</HStack>
													) ) }
													<HStack spacing={ 2 } justify="flex-start">
														<Icon icon={ check } />
														<Text>{ plan.storage() }</Text>
													</HStack>
													{ added.length === 0 && plan.later.length > 0 && (
														<Text variant="muted">
															{ sprintf(
																/* translators: %s is a list of tools, such as Performance and Monitoring */
																__( 'Does not add %s. They start at Business.' ),
																new Intl.ListFormat( undefined, {
																	style: 'long',
																	type: 'conjunction',
																} ).format( plan.later.map( ( tool ) => tool.name ) )
															) }
														</Text>
													) }
												</VStack>
											</VStack>
										</CardBody>
									</Card>
								);
							} ) }
						</Grid>
					</VStack>
				</div>

				<HStack spacing={ 5 } justify="flex-start" wrap>
					<Text variant="muted">{ __( 'More ways to get more from your site' ) }</Text>
					{ others.map( ( item ) => (
						<RouterLink key={ item.id } to={ `/sites/${ site.slug }/fix/${ item.id }` }>
							{ item.worry }
						</RouterLink>
					) ) }
				</HStack>
			</VStack>
		</PageLayout>
	);
}

/**
 * Each problem gets its own picture of the tool it is missing, so the three pages do not look alike:
 * Speed shows load times as bars, Control shows a terminal, and the others show a list of rows. The
 * data is made up.
 */
type Preview =
	| { kind: 'speed'; title: string }
	| { kind: 'terminal'; title: string }
	| { kind: 'browser'; title: string }
	| { kind: 'rows'; title: string; rows: { primary: string; secondary: string; action: string }[] };

function getPreview( id: string ): Preview {
	if ( id === 'slow' ) {
		return { kind: 'speed', title: __( 'Performance' ) };
	}
	if ( id === 'domain' ) {
		return { kind: 'browser', title: __( 'Your address' ) };
	}
	if ( id === 'control' ) {
		return { kind: 'terminal', title: __( 'SFTP and SSH' ) };
	}
	return { kind: 'rows', ...getRowsPreview( id ) };
}

function PreviewBody( { preview }: { preview: Preview } ) {
	if ( preview.kind === 'speed' ) {
		return <SpeedPreview />;
	}
	if ( preview.kind === 'terminal' ) {
		return <TerminalPreview />;
	}
	if ( preview.kind === 'browser' ) {
		return <BrowserPreview />;
	}
	return (
		<VStack spacing={ 6 }>
			{ preview.rows.map( ( row ) => (
				<HStack key={ row.primary } justify="space-between" spacing={ 4 }>
					<VStack spacing={ 0 }>
						<Text weight={ 500 }>{ row.primary }</Text>
						<Text variant="muted">{ row.secondary }</Text>
					</VStack>
					<Button variant="secondary" disabled __next40pxDefaultSize>
						{ row.action }
					</Button>
				</HStack>
			) ) }
		</VStack>
	);
}

// The real Performance report component, fed a made-up report so the page shows the actual screen.
const SAMPLE_REPORT = {
	audits: {},
	crux_score: 0,
	performance: 54,
	overall_score: 54,
	fcp: 2400,
	lcp: 4300,
	cls: 0.02,
	ttfb: 620,
	tbt: 100,
	inp: 180,
	is_wpcom: true,
	is_wordpress: true,
	fullPageScreenshot: { screenshot: { data: '', height: 0, width: 0 }, nodes: {} },
	// A made-up month of history, so the real chart is shown rather than the empty-state notice.
	history: {
		collection_period: Array.from( { length: 25 }, ( _, i ) => {
			const date = new Date( 2026, 10, 15 + i );
			return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
		} ),
		metrics: {
			fcp: [
				2900, 2850, 2700, 2750, 2600, 2650, 2500, 2550, 2450, 2500, 2400, 2450, 2350, 2400, 2300,
				2350, 2250, 2300, 2200, 2250, 2150, 2200, 2100, 2150, 2100,
			],
			lcp: [ 4300 ],
			cls: [ 0.02 ],
			ttfb: [ 620 ],
			tbt: [ 100 ],
			inp: [ 180 ],
		},
	},
} as unknown as SitePerformanceReport;

function SpeedPreview() {
	return (
		<div className="frustration-real-ui" aria-hidden="true">
			<CoreMetrics report={ SAMPLE_REPORT } onRecommendationsFilterChange={ () => {} } />
		</div>
	);
}

// A browser window showing a site on its own domain, with a mailbox on it too. The names are made up.
function BrowserPreview() {
	return (
		<div className="frustration-browser" aria-hidden="true">
			<div className="frustration-browser__bar">
				<Icon icon={ lock } size={ 16 } />
				<Text weight={ 500 }>weekendrecipes.com</Text>
			</div>
			<div className="frustration-browser__page">
				<Text size={ 24 } lineHeight="28px" weight={ 600 }>
					{ __( 'Weekend Recipes' ) }
				</Text>
				<Text variant="muted">{ __( 'Slow food for slow days.' ) }</Text>
				<div className="frustration-browser__lines">
					<div />
					<div />
					<div />
				</div>
			</div>
			<div className="frustration-browser__mail">
				<Icon icon={ envelope } size={ 16 } />
				<Text>hello@weekendrecipes.com</Text>
			</div>
		</div>
	);
}

const TERMINAL_LINES = [
	'$ sftp mysite@sftp.wp.com',
	'Connected.',
	'sftp> ls wp-content',
	'plugins   themes   uploads',
	'$ git push origin main',
	'Deploying to your site... done',
];

function TerminalPreview() {
	return (
		<div className="frustration-terminal" aria-hidden="true">
			{ TERMINAL_LINES.map( ( line ) => (
				<div key={ line }>{ line }</div>
			) ) }
		</div>
	);
}

/**
 * Sample rows for the tools that are shown as a list.
 */
function getRowsPreview( id: string ) {
	if ( id === 'plugins' ) {
		return {
			title: __( 'Plugins and themes' ),
			rows: [
				{
					primary: __( 'Contact forms' ),
					secondary: __( 'Plugin: let visitors get in touch' ),
					action: __( 'Install' ),
				},
				{
					primary: __( 'Online shop' ),
					secondary: __( 'Plugin: sell products and services' ),
					action: __( 'Install' ),
				},
				{
					primary: __( 'Magazine' ),
					secondary: __( 'Theme: a bolder look for your posts' ),
					action: __( 'Activate' ),
				},
				{
					primary: __( 'Portfolio' ),
					secondary: __( 'Theme: show off your work' ),
					action: __( 'Activate' ),
				},
			],
		};
	}
	return {
		title: __( 'Backups' ),
		rows: [
			{
				primary: __( 'Today, 9:41 am' ),
				secondary: __( 'Before a plugin update' ),
				action: __( 'Restore' ),
			},
			{
				primary: __( 'Today, 6:02 am' ),
				secondary: __( 'Automatic backup' ),
				action: __( 'Restore' ),
			},
			{
				primary: __( 'Yesterday, 11:15 pm' ),
				secondary: __( 'Before a theme change' ),
				action: __( 'Restore' ),
			},
			{
				primary: __( 'Yesterday, 3:20 pm' ),
				secondary: __( 'Automatic backup' ),
				action: __( 'Restore' ),
			},
		],
	};
}
