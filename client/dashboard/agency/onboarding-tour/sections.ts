import { __, sprintf } from '@wordpress/i18n';
import { buildsStores, hasAnswers } from '../signup-answers';
import agencyTiersDrawing from './images/tour/agency-tiers.svg';
import marketplaceDrawing from './images/tour/marketplace.svg';
import migrationsDrawing from './images/tour/migrations.svg';
import overviewDrawing from './images/tour/overview.svg';
import referralsDrawing from './images/tour/referrals.svg';
import sitesDrawing from './images/tour/sites.svg';
import type { OnboardingTourSectionId } from './section-ids';
import type { SignupAnswers, SignupGoal } from '../signup-answers';
import type { ReactNode } from 'react';

export type { OnboardingTourSectionId };

export interface OnboardingTourLinks {
	overview: string;
	sites: string;
	marketplace: string;
	referrals: string;
	migrations: string;
	tiers: string;
}

export interface OnboardingTourSection {
	id: OnboardingTourSectionId;
	/** Label in the section list. */
	title: string;
	heading: string;
	descriptions: ReactNode[];
	hint?: ReactNode;
	drawing: string;
	/** Shows the partner team's hello video in the top area instead of the drawing. */
	video?: boolean;
	/** Leaves the tour for the screen the section describes. */
	explore?: { label: string; href: string };
	nextLabel?: string;
}

export function getOnboardingTourSections(
	links: OnboardingTourLinks,
	firstName?: string,
	answers?: SignupAnswers
): OnboardingTourSection[] {
	// WooPayments is only worth a line to agencies that build stores, or that didn't say.
	const mentionWooPayments = ! answers || ! hasAnswers( answers ) || buildsStores( answers );
	const sections: OnboardingTourSection[] = [
		{
			id: 'overview',
			title: __( 'Welcome' ),
			heading: firstName
				? sprintf(
						/* translators: %s is the user's first name */
						__( 'Welcome, %s!' ),
						firstName
					)
				: __( 'Welcome to Automattic for Agencies!' ),
			descriptions: [
				__(
					'Manage client sites, buy at agency prices and earn on what your clients use, all from one dashboard.'
				),
				__( 'This quick tour shows you around. Leave any time and we’ll save your place.' ),
			],
			drawing: overviewDrawing,
			video: true,
			nextLabel: __( 'Start tour' ),
		},
		{
			id: 'sites',
			title: __( 'Sites' ),
			heading: __( 'Every client site in one place' ),
			descriptions: [
				__(
					'Connect any site, wherever it’s hosted, with a lightweight plugin. Then track performance, speed things up and keep every site secure and backed up with Jetpack.'
				),
				__( 'Sites hosted on Pressable get Jetpack Complete at no extra cost.' ),
				__( 'Invite your team, so everyone can help manage sites and keep clients happy.' ),
			],
			drawing: sitesDrawing,
			explore: { label: __( 'Connect a site' ), href: links.sites },
		},
		{
			id: 'marketplace',
			title: __( 'Marketplace' ),
			heading: __( 'Buy at a discount, or refer and earn' ),
			descriptions: [
				sprintf(
					/* translators: 1: the largest volume discount, e.g. 77; 2: the largest referral commission, e.g. 50. Both are percentages. */
					__(
						'Get hosting, Jetpack and Woo in one place. Buy for clients with volume discounts of up to %1$d%%, or switch to referral mode: your clients pay, and you earn up to %2$d%% recurring commission.'
					),
					77,
					50
				),
				__(
					'Everything you buy lands in Purchases, where you assign licenses, manage hosting and find every invoice.'
				),
			],
			drawing: marketplaceDrawing,
			explore: { label: __( 'Explore the marketplace' ), href: links.marketplace },
		},
		{
			id: 'referrals',
			title: __( 'Referrals' ),
			heading: __( 'Earn on what your clients use' ),
			descriptions: [
				__(
					'See every referral, your total commission and upcoming payouts in one place. Earn 20% recurring commission on WordPress.com and Pressable hosting, and 50% on Woo and Jetpack products.'
				),
				...( mentionWooPayments
					? [
							__(
								'Build stores with WooCommerce? You also earn a share of sales when your clients use WooPayments.'
							),
						]
					: [] ),
			],
			drawing: referralsDrawing,
			explore: { label: __( 'View referrals' ), href: links.referrals },
		},
		{
			id: 'migrations',
			title: __( 'Migrations' ),
			heading: __( 'Better hosting for your clients' ),
			descriptions: [
				__(
					'Move client sites to WordPress.com or Pressable, both on WP Cloud, the only cloud platform built just for WordPress.'
				),
				__(
					'Start with five free WordPress.com development sites and pay only when you launch, or try a free Pressable demo.'
				),
			],
			drawing: migrationsDrawing,
			explore: { label: __( 'View migration offer' ), href: links.migrations },
		},
		{
			id: 'agency-tiers',
			title: __( 'Agency Tiers' ),
			heading: __( 'Unlock more as you grow' ),
			descriptions: [
				__(
					'As your agency grows, Agency Tiers unlock co-marketing, pre-qualified leads and a dedicated partner manager.'
				),
				__(
					'At the Agency Partner tier, you can be listed in the Woo, Pressable, WordPress.com and Jetpack partner directories, where businesses go to find help.'
				),
			],
			drawing: agencyTiersDrawing,
		},
	];
	return answers ? orderForGoals( sections, answers.goals ) : sections;
}

/** The sections each goal brings forward, best match first. */
const GOAL_SECTIONS: Record< SignupGoal, OnboardingTourSectionId[] > = {
	more_leads: [ 'agency-tiers' ],
	passive_income: [ 'referrals', 'marketplace' ],
	better_hosting: [ 'migrations' ],
	optimize_operations: [ 'sites' ],
	ai_client_work: [],
	adapt_services: [],
};

/**
 * The welcome first, then the sections for the agency's goals in the order it ranked them,
 * then the rest in their usual order.
 */
function orderForGoals(
	sections: OnboardingTourSection[],
	goals: SignupGoal[]
): OnboardingTourSection[] {
	const first: OnboardingTourSectionId[] = [
		'overview',
		...goals.flatMap( ( goal ) => GOAL_SECTIONS[ goal ] ),
	];
	const rank = ( id: OnboardingTourSectionId ) => {
		const index = first.indexOf( id );
		return index === -1 ? first.length : index;
	};
	return sections
		.map( ( section, index ) => ( { section, index } ) )
		.sort( ( a, b ) => rank( a.section.id ) - rank( b.section.id ) || a.index - b.index )
		.map( ( { section } ) => section );
}
