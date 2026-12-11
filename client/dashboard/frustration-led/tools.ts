import { HostingFeatures } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import { __ } from '@wordpress/i18n';
import type { HostingFeatureSlug } from '@automattic/api-core';

/**
 * The locked developer tools, gathered into one place. `feature` is the plan feature the real page
 * checks, so a tool is locked on exactly the sites where its own page shows an upsell.
 * `requirement` follows the plan rules WordPress.com enforces (checked against the plans entitlements,
 * December 2026): SFTP, SSH, deployments, logs, and the PHP, database and defensive-mode settings
 * are on every paid plan; Performance, Monitoring, Edge rules and self-serve Backups and Scan are
 * on Business and Commerce. Premium opens the same tools as Personal.
 */
export interface DeveloperTool {
	id: string;
	group: 'safety' | 'access' | 'performance' | 'server';
	feature: HostingFeatureSlug;
	requirement: 'any' | 'business-or-commerce';
	/** Path under `/sites/$siteSlug`. */
	path: string;
	name: string;
	summary: string;
	/** What the person cannot do while it is locked, said as the problem. */
	blocked: string;
}

export function getDeveloperTools(): DeveloperTool[] {
	return [
		{
			// The plans catalogue lists backups for Personal as well, but only Business and Commerce
			// advertise them, so the pages pitch them as a Business feature.
			id: 'backups',
			group: 'safety',
			feature: HostingFeatures.BACKUPS_SELF_SERVE,
			requirement: 'business-or-commerce',
			path: '/backups',
			name: __( 'Backups' ),
			summary: __( 'A restore point for every change, with one-click restore.' ),
			blocked: __( "You can't restore this site if something breaks." ),
		},
		{
			id: 'scan',
			group: 'safety',
			feature: HostingFeatures.SCAN_SELF_SERVE,
			requirement: 'business-or-commerce',
			path: '/scan',
			name: __( 'Malware scan' ),
			summary: __( 'Find malware and threats on your site.' ),
			blocked: __( "You can't scan this site for malware." ),
		},
		{
			id: 'sftp-ssh',
			group: 'access',
			feature: HostingFeatures.SFTP,
			requirement: 'any',
			path: '/settings/sftp-ssh',
			name: __( 'SFTP and SSH' ),
			summary: __( 'Direct access to your site’s files.' ),
			blocked: __( "You can't connect to your site's files over SFTP or SSH." ),
		},
		{
			id: 'deployments',
			group: 'access',
			feature: HostingFeatures.DEPLOYMENT,
			requirement: 'any',
			path: '/deployments',
			name: __( 'Deployments' ),
			summary: __( 'Deploy from GitHub.' ),
			blocked: __( "You can't deploy from GitHub." ),
		},
		{
			id: 'logs',
			group: 'performance',
			feature: HostingFeatures.LOGS,
			requirement: 'any',
			path: '/logs',
			name: __( 'Server logs' ),
			summary: __( 'Access detailed logs.' ),
			blocked: __( "You can't see what your server is logging." ),
		},
		{
			id: 'performance',
			group: 'performance',
			feature: HostingFeatures.PERFORMANCE,
			requirement: 'business-or-commerce',
			path: '/performance',
			name: __( 'Performance' ),
			summary: __( 'Optimize your site’s performance.' ),
			blocked: __( "You can't see what is slowing your site down." ),
		},
		{
			id: 'monitoring',
			group: 'performance',
			feature: HostingFeatures.MONITOR,
			requirement: 'business-or-commerce',
			path: '/monitoring',
			name: __( 'Monitoring' ),
			summary: __( 'Monitor server stats.' ),
			blocked: __( "You can't see your server's stats." ),
		},
		{
			id: 'php',
			group: 'server',
			feature: HostingFeatures.PHP,
			requirement: 'any',
			path: '/settings/php',
			name: __( 'PHP version' ),
			summary: __( 'Choose the PHP version your site runs on.' ),
			blocked: __( "You can't choose the PHP version your site runs on." ),
		},
		{
			id: 'database',
			group: 'server',
			feature: HostingFeatures.DATABASE,
			requirement: 'any',
			path: '/settings/database',
			name: __( 'Database' ),
			summary: __( 'Fast, familiar database access.' ),
			blocked: __( "You can't open your site's database." ),
		},
		{
			// Every paid plan includes a free domain for the first year (free_domain_credit in the
			// plans catalogue). The feature below only marks the tool locked on Free sites.
			id: 'custom-domain',
			group: 'access',
			feature: HostingFeatures.DEFENSIVE_MODE,
			requirement: 'any',
			path: '/domains',
			name: __( 'Your own domain' ),
			summary: __( 'An address of your own, free for the first year.' ),
			blocked: __( "You can't use your own domain." ),
		},
		{
			// Every paid plan lists atomic, install-plugins and upload-themes.
			id: 'plugins-themes',
			group: 'access',
			feature: HostingFeatures.DEFENSIVE_MODE,
			requirement: 'any',
			path: '/plugins',
			name: __( 'Plugins and themes' ),
			summary: __( 'Install any plugin and upload any theme.' ),
			blocked: __( "You can't install plugins or upload themes." ),
		},
		{
			id: 'defensive-mode',
			group: 'server',
			feature: HostingFeatures.DEFENSIVE_MODE,
			requirement: 'any',
			path: '/settings/defensive-mode',
			name: __( 'Defensive mode' ),
			summary: __( 'Protect your site while it is under attack.' ),
			blocked: __( "You can't switch on defensive mode when your site is under attack." ),
		},
		...( isEnabled( 'hosting/edge-rules' )
			? [
					{
						id: 'edge-rules',
						group: 'server' as const,
						feature: HostingFeatures.EDGE_RULES,
						requirement: 'business-or-commerce' as const,
						path: '/edge-rules',
						name: __( 'Edge rules' ),
						summary: __( 'Control traffic at the edge.' ),
						blocked: __( "You can't control traffic before it reaches your site." ),
					},
				]
			: [] ),
	];
}

export function getGroupLabels(): Record< DeveloperTool[ 'group' ], string > {
	return {
		safety: __( 'Safety net' ),
		access: __( 'Access and deploy' ),
		performance: __( 'Performance and logs' ),
		server: __( 'Server settings' ),
	};
}

/**
 * Prices in US dollars a month, billed yearly, from the plans catalogue. They must come from the
 * plans API before this ships.
 */
export const PROTOTYPE_PRICES = { personal: 4, premium: 8, business: 25 };
// Confirmed yearly prices: Personal $48 ($4 a month), Premium $96 ($8), Business $300 ($25),
// Commerce $540 ($45). Premium opens the same tools as Personal, so it is never a rung; the pricing
// cards show it as a step of its own.

/**
 * What to recommend. Any locked tool outside the "any paid plan" set needs Business, otherwise the
 * cheaper plan is enough.
 */
export function recommendPlan( tools: DeveloperTool[], isFree: boolean ): 'personal' | 'business' {
	// A site that already pays has nothing cheaper to move to.
	if ( ! isFree ) {
		return 'business';
	}
	return tools.some( ( tool ) => tool.requirement !== 'any' ) ? 'business' : 'personal';
}

/**
 * The problems people actually have, in their words, each fixed by a group of locked tools. The
 * order follows what the upsell data says earns the most: the safety bundle first, then speed,
 * then control. The wording is a hypothesis to test, not a finding.
 */
export interface Frustration {
	id: 'domain' | 'plugins' | 'break' | 'slow' | 'control';
	/** Only pitched to sites that are not on a paid plan. */
	freeOnly?: boolean;
	/** The worry, as the person would say it. Used for links between pages. */
	worry: string;
	/** Overview card: a short label, a one-line problem and a sentence under it. */
	card: { label: string; heading: string; description: string };
	/** The page's H1: the problem, stated plainly. */
	headline: string;
	/** The line under the H1. */
	subline: string;
	/** Said after "Your plan ended." when the site had the tools and lost them. */
	expiredLine: string;
	/** How it gets fixed, one block each. */
	fixes: { title: string; text: string }[];
	toolIds: string[];
	/** The tools the headline promises. They decide the plan the page leads with. Defaults to all. */
	coreToolIds?: string[];
}

export function getFrustrations(): Frustration[] {
	return [
		{
			id: 'domain',
			freeOnly: true,
			worry: __( 'Get a site address you’re proud of' ),
			card: {
				label: __( 'Your address' ),
				heading: __( 'Your address says “free site”.' ),
				description: __( 'Look like the real thing, with a domain people trust and remember.' ),
			},
			headline: __( 'Get a site address you’re proud of.' ),
			subline: __(
				'Choose your own domain, free for the first year, and look like the real thing from day one.'
			),
			fixes: [
				{
					title: __( 'An address people remember' ),
					text: __( 'A short domain is easy to say, easy to type and fits on a business card.' ),
				},
				{
					title: __( 'A site people trust' ),
					text: __(
						'A domain of your own, not a free address, shows visitors a real person or business is behind it.'
					),
				},
				{
					title: __( 'Yours to keep' ),
					text: __( 'You own the domain, so you can take it with you if you ever move your site.' ),
				},
			],
			expiredLine: __( 'Get your domain and plugins back.' ),
			toolIds: [ 'custom-domain' ],
		},
		{
			id: 'plugins',
			freeOnly: true,
			worry: __( 'Do more with your site' ),
			card: {
				label: __( 'Plugins and themes' ),
				heading: __( 'Want to do more with your site?' ),
				description: __( 'Install any plugin and choose from more themes. Upgrade to do more.' ),
			},
			headline: __( 'Do more with your site.' ),
			subline: __(
				'Install any plugin and choose from more themes to add the features and the look your site needs.'
			),
			fixes: [
				{
					title: __( 'Add any plugin' ),
					text: __( 'Install plugins from the directory, or upload your own.' ),
				},
				{
					title: __( 'Unlock more themes' ),
					text: __( 'Choose from more themes, or upload one you already have.' ),
				},
				{
					title: __( 'Add features when you need them' ),
					text: __( 'Start simple and add forms, bookings or a shop as your site grows.' ),
				},
			],
			expiredLine: __( 'Get your plugins and themes back.' ),
			toolIds: [ 'plugins-themes' ],
		},
		{
			id: 'break',
			worry: __( 'Make every mistake undoable' ),
			card: {
				label: __( 'Safety' ),
				heading: __( 'Site broke? There’s no undo.' ),
				description: __( 'One bad update shouldn’t cost you everything you’ve built.' ),
			},
			headline: __( 'Make every mistake undoable.' ),
			subline: __( 'A bad update or a wrong click becomes a one-click restore, not a disaster.' ),
			fixes: [
				{
					title: __( 'Every change is saved as it happens' ),
					text: __(
						'Backups keep a restore point for each edit, so there is always a safe place to return to.'
					),
				},
				{
					title: __( 'Undo with one click' ),
					text: __(
						'Pick the moment before it went wrong and restore it. No developer, no support ticket.'
					),
				},
				{
					title: __( 'Spot trouble before visitors do' ),
					text: __(
						'The malware scan looks for threats, so you hear about a problem before your visitors do.'
					),
				},
			],
			expiredLine: __( 'Get your safety net back.' ),
			toolIds: [ 'backups', 'scan' ],
		},
		{
			id: 'slow',
			worry: __( 'See what’s slowing your site' ),
			card: {
				label: __( 'Speed' ),
				heading: __( 'Want a faster site?' ),
				description: __( 'Don’t let visitors leave before your page even loads.' ),
			},
			headline: __( 'See exactly what’s slowing your site.' ),
			subline: __(
				'Score your page speed on the metrics Google uses and get recommendations for what to fix first.'
			),
			fixes: [
				{
					title: __( 'Measure your page speed' ),
					text: __(
						'Performance scores your pages on the metrics Google uses, on mobile and desktop, with personalized recommendations.'
					),
				},
				{
					title: __( 'Watch your server' ),
					text: __(
						'Monitoring charts your server traffic, response codes and response times, so you can spot a spike.'
					),
				},
				{
					title: __( 'Read what the server says' ),
					text: __( 'Server logs show the errors and requests behind a slow or broken page.' ),
				},
			],
			expiredLine: __( 'Get your speed insights back.' ),
			toolIds: [ 'performance', 'monitoring', 'logs' ],
			coreToolIds: [ 'performance', 'monitoring' ],
		},
		{
			id: 'control',
			worry: __( 'Take full control of your site' ),
			card: {
				label: __( 'Control' ),
				heading: __( 'Post editor frustrating you?' ),
				description: __( 'Stop working around it. Build the way you want to.' ),
			},
			headline: __( 'Take full control of your site.' ),
			subline: __(
				'Work on your files over SFTP, deploy from GitHub and open the database, well beyond the editor.'
			),
			fixes: [
				{
					title: __( 'Get into your files' ),
					text: __(
						'Connect over SFTP or SSH and work on your site the way you work everywhere else.'
					),
				},
				{
					title: __( 'Ship from GitHub' ),
					text: __( 'Deploy from a repository and keep your changes in version control.' ),
				},
				{
					title: __( 'Open the database, pick your PHP' ),
					text: __( 'Inspect your data, choose the PHP version and control traffic at the edge.' ),
				},
			],
			expiredLine: __( 'Get your files, GitHub and database back.' ),
			toolIds: [ 'sftp-ssh', 'deployments', 'database', 'php', 'edge-rules' ],
		},
	];
}

export interface Rung {
	plan: 'personal' | 'business';
	/** The locked tools this plan opens, from the lowest rung up: each rung includes the ones below. */
	tools: DeveloperTool[];
}

/**
 * The step-up for one problem. A rung is a plan, and it lists what that plan opens of the tools
 * still locked on the site. A Free site sees Personal first when it opens anything in the group,
 * then Business. A site that already pays is only offered what is above it. Rungs that open
 * nothing new are left out, so a problem fixed only by Business shows one rung.
 */
export function getRungs( locked: DeveloperTool[], isFree: boolean ): Rung[] {
	const personal = locked.filter( ( tool ) => tool.requirement === 'any' );
	const rungs: Rung[] = [];
	if ( isFree && personal.length ) {
		rungs.push( { plan: 'personal', tools: personal } );
	}
	// Business opens everything still locked.
	if ( locked.length > personal.length || ! isFree ) {
		rungs.push( { plan: 'business', tools: locked } );
	}
	return rungs;
}

export type PlanState = 'free' | 'paid' | 'expired';

/**
 * Where the site stands, which decides what the pages say. A free site has never had the tools; a
 * site whose paid plan or trial has ended had them and lost them; a paid site is only missing what
 * the next plan up adds.
 */
export function getPlanState( site: {
	plan?: { is_free?: boolean; expired?: boolean };
} ): PlanState {
	if ( site.plan?.expired ) {
		return 'expired';
	}
	return site.plan?.is_free ? 'free' : 'paid';
}
