import { __ } from '@wordpress/i18n';
import { buildsStores } from '../../signup-answers';
import type { SignupAnswers } from '../../signup-answers';

/**
 * Which version of the in-review Home an agency gets: its top goal, with recurring revenue
 * split by whether it builds stores. Agencies with no goals, or only "Other", get the
 * general version.
 */
export type ReviewAnswer =
	'more_leads' | 'stores' | 'recurring' | 'hosting' | 'operations' | 'ai' | 'adapt' | 'none';

export function getReviewAnswer( answers: SignupAnswers ): ReviewAnswer {
	switch ( answers.goals[ 0 ] ) {
		case 'more_leads':
			return 'more_leads';
		case 'passive_income':
			return buildsStores( answers ) ? 'stores' : 'recurring';
		case 'better_hosting':
			return 'hosting';
		case 'optimize_operations':
			return 'operations';
		case 'ai_client_work':
			return 'ai';
		case 'adapt_services':
			return 'adapt';
		default:
			return 'none';
	}
}

export interface CallCopy {
	title: string;
	pitch: string;
	points: string[];
}

/** The free call, pitched at the agency's top goal: who it's with, and what it covers. */
export function getCallCopy( answers: SignupAnswers ): CallCopy {
	switch ( getReviewAnswer( answers ) ) {
		case 'more_leads':
			return {
				title: __( 'Let’s find your next clients together' ),
				pitch: __(
					'Get on a free call with one of us. Tell us who your best clients are, and we’ll show you how agencies here win more like them.'
				),
				points: [
					__( 'How referrals bring work back to you' ),
					__( 'Reaching Agency Partner, and a listing in our directories' ),
					__( 'Where your first referral could come from' ),
				],
			};
		case 'stores':
			return {
				title: __( 'Walk us through your client stores' ),
				pitch: __(
					'Bring a store or two to a free call. We’ll look at them with you and point out where the recurring revenue is.'
				),
				points: [
					__( 'Revenue share on WooPayments sales' ),
					__( 'The Woo extensions worth referring first' ),
					__( 'When the first payout lands' ),
				],
			};
		case 'recurring':
			return {
				title: __( 'Ask us what’s worth referring' ),
				pitch: __(
					'On a free call, we’ll go through what your clients already pay for and what you could earn on it, every renewal.'
				),
				points: [
					__( 'The products worth referring first' ),
					__( 'Earning on hosting you already recommend' ),
					__( 'How quarterly payouts work' ),
				],
			};
		case 'hosting':
			return {
				title: __( 'Plan your move with our team' ),
				pitch: __(
					'Moving client sites is easier with a plan. Book a free call and we’ll map it out with you.'
				),
				points: [
					__( 'Where your client sites live today' ),
					__( 'Which to move first, and to WordPress.com or Pressable' ),
					__( 'Migration help and current offers' ),
				],
			};
		case 'operations':
			return {
				title: __( 'Walk us through how you work' ),
				pitch: __(
					'Show us your day on a free call, and we’ll show you what could move into one dashboard.'
				),
				points: [
					__( 'Backups, updates and uptime across every site' ),
					__( 'Buying for clients at agency prices' ),
					__( 'Bringing your team in' ),
				],
			};
		case 'ai':
			return {
				title: __( 'Swap AI ideas with our team' ),
				pitch: __(
					'Tell us what your clients keep asking for, and we’ll show you where AI already helps agencies like yours.'
				),
				points: [
					__( 'Building client sites faster with Spacefast' ),
					__( 'AI tools you can add to client sites' ),
					__( 'What to try first' ),
				],
			};
		case 'adapt':
			return {
				title: __( 'Let’s work out what clients want next' ),
				pitch: __(
					'AI is changing what clients expect from an agency. On a free call, we’ll help you work out what to offer next.'
				),
				points: [
					__( 'What you offer today, and what’s shifting' ),
					__( 'New services agencies are adding' ),
					__( 'Where we can help you build them' ),
				],
			};
		default:
			return {
				title: __( 'Say hi to the partner team' ),
				pitch: __(
					'We’d like to hear about your agency. Book a free call and we’ll help you get the most out of being a partner.'
				),
				points: [
					__( 'What you build, and for whom' ),
					__( 'What to refer first' ),
					__( 'How and when you get paid' ),
				],
			};
	}
}

export type ApprovalIcon =
	| 'people'
	| 'dollar'
	| 'tag'
	| 'institution'
	| 'store'
	| 'repeat'
	| 'cloud'
	| 'code'
	| 'trending-up'
	| 'backup';

export interface ApprovalItem {
	id: string;
	/** The WPDS icon drawn in the card's badge. */
	icon: ApprovalIcon;
	title: string;
	description: string;
	/** One line of detail under the description. */
	note: string;
}

const item = (
	id: string,
	icon: ApprovalIcon,
	title: string,
	description: string,
	note: string
): ApprovalItem => ( { id, icon, title, description, note } );

/**
 * What approval opens, four cards written for the agency's top goal. Rates are the program's
 * published ones (automattic.com/for-agencies/program-incentives): 50% on Jetpack and Woo-owned
 * extensions, 20% on hosting, 10% on WordPress VIP for every partner, WooPayments at 5 bps on new
 * stores and from $500K a year on existing ones, payouts quarterly from $50.
 */
export function getApprovalItems( answers: SignupAnswers ): ApprovalItem[] {
	const qualifiedLeads = __( 'Qualified leads open at Agency Pro, $5,000.' );
	const paidFrom50 = __( 'Paid quarterly, once you pass $50.' );
	const hostingFrom = __( 'WordPress.com hosting from $8.50 a site.' );
	const devSites = __( 'WordPress.com development sites.' );
	const vipNote = __( 'Open to every partner once you’re approved.' );
	const directory = item(
		'directory',
		'people',
		__( 'Get listed where clients look' ),
		__(
			'Pass $1,200 in referrals and we list you in the Woo, Pressable, WordPress.com and Jetpack directories.'
		),
		qualifiedLeads
	);
	const referHosting = item(
		'refer-hosting',
		'repeat',
		__( 'Earn 20% on hosting referrals' ),
		__( 'Refer WordPress.com or Pressable plans and earn on every renewal.' ),
		paidFrom50
	);
	const hosting = item(
		'hosting',
		'cloud',
		__( 'Host every client site with us' ),
		__(
			'WordPress.com and Pressable get cheaper with every site you add. Pressable includes Jetpack Complete.'
		),
		__( '$8.50 a site at 10 or more on WordPress.com.' )
	);

	switch ( getReviewAnswer( answers ) ) {
		case 'more_leads':
			return [
				directory,
				item(
					'refer',
					'dollar',
					__( 'Every client can pay you twice' ),
					__( 'Bill for your work, and earn 50% on the Jetpack and Woo products they buy.' ),
					__( '20% on hosting. Paid quarterly.' )
				),
				item(
					'purchase',
					'tag',
					__( 'Win bids with up to 77% off' ),
					__( 'Agency prices keep your proposals low and your margin intact.' ),
					hostingFrom
				),
				item(
					'vip',
					'institution',
					__( 'Earn on projects too big for you' ),
					__( 'Refer enterprise prospects to WordPress VIP and earn 10% of their first year.' ),
					vipNote
				),
			];
		case 'stores':
			return [
				item(
					'refer',
					'dollar',
					__( 'Earn 50% on Woo extensions' ),
					__( 'Refer extensions and earn on every renewal, for as long as the client stays.' ),
					__( 'Woo-owned extensions. Paid quarterly.' )
				),
				item(
					'woopayments',
					'store',
					__( 'Earn $500 per $1M in store sales' ),
					__(
						'WooPayments shares what new client stores process. Connect the stores you run now within 30 days.'
					),
					__( 'Stores you run now count from $500K a year.' )
				),
				item(
					'purchase',
					'tag',
					__( 'Up to 77% off what stores run on' ),
					__(
						'Buy Woo extensions, Jetpack and hosting at agency prices, and bill clients your way.'
					),
					hostingFrom
				),
				directory,
			];
		case 'recurring':
			return [
				item(
					'refer',
					'dollar',
					__( 'Earn 50% on Jetpack' ),
					__( 'Refer backups, security and performance, and earn on every renewal.' ),
					paidFrom50
				),
				referHosting,
				item(
					'vip',
					'institution',
					__( 'Earn 10% on WordPress VIP' ),
					__( 'Refer your biggest clients and earn 10% of their first year.' ),
					vipNote
				),
				item(
					'directory',
					'people',
					__( 'Get listed where clients look' ),
					__( 'Your referrals count too. Pass $1,200 and we list you in our partner directories.' ),
					qualifiedLeads
				),
			];
		case 'hosting':
			return [
				hosting,
				item(
					'migrations',
					'trending-up',
					__( 'Get paid to migrate sites' ),
					__( 'Our migration offers pay a bonus for every site you move from another host.' ),
					__( 'Offers change. Ask about the current one on your call.' )
				),
				referHosting,
				directory,
			];
		case 'operations':
			return [
				item(
					'team',
					'people',
					__( 'Bring your whole team in' ),
					__( 'Everyone manages, buys and refers from one dashboard, with no shared logins.' ),
					__( 'Team invites open once you’re approved.' )
				),
				item(
					'purchase',
					'tag',
					__( 'Up to 77% off care-plan costs' ),
					__( 'Jetpack backups, security and hosting at agency prices, managed in one place.' ),
					hostingFrom
				),
				hosting,
				item(
					'dev-sites',
					'code',
					__( 'Build free until launch' ),
					__( 'Start client builds on development sites and pay nothing until they go live.' ),
					devSites
				),
			];
		case 'ai':
			return [
				item(
					'purchase',
					'tag',
					__( 'Build faster, keep the savings' ),
					__( 'Buy products and hosting at up to 77% off, and bill clients your way.' ),
					hostingFrom
				),
				item(
					'dev-sites',
					'code',
					__( 'Try ideas on free dev sites' ),
					__( 'Spin up a site for every experiment, and pay nothing until one goes live.' ),
					devSites
				),
				item(
					'refer',
					'dollar',
					__( 'Earn 50% on Jetpack and Woo' ),
					__( 'Refer what your clients need and earn on every renewal.' ),
					__( '20% on hosting. Paid quarterly.' )
				),
				item(
					'directory',
					'people',
					__( 'Get listed where clients look' ),
					__(
						'Pass $1,200 in referrals and we list you where businesses look for an agency that knows AI.'
					),
					qualifiedLeads
				),
			];
		case 'adapt':
			return [
				item(
					'directory',
					'people',
					__( 'Show businesses what you offer' ),
					__( 'Reach $1,200 in referrals and get listed with the services you offer today.' ),
					qualifiedLeads
				),
				item(
					'purchase',
					'backup',
					__( 'Turn builds into care plans' ),
					__( 'Resell backups, security and hosting at up to 77% off as a monthly plan.' ),
					hostingFrom
				),
				item(
					'refer',
					'dollar',
					__( 'Earn 50% on what clients keep' ),
					__( 'Refer Jetpack and Woo and earn on every renewal, beyond billable hours.' ),
					paidFrom50
				),
				referHosting,
			];
		default:
			return [
				item(
					'refer',
					'dollar',
					__( 'Earn 50% on Jetpack and Woo' ),
					__( 'Refer them from the Marketplace and earn on every renewal.' ),
					paidFrom50
				),
				referHosting,
				item(
					'purchase',
					'tag',
					__( 'Up to 77% off Jetpack, Woo and hosting' ),
					__( 'Buy for your clients at agency prices and bill them your way.' ),
					hostingFrom
				),
				directory,
			];
	}
}

/** The setup cards shown while an agency is in review. */
export type WaitCardId = 'sites' | 'marketplace' | 'profile' | 'ai';

/** The four things that work before approval, in the order that suits the agency's top goal. */
export function getWaitOrder( answer: ReviewAnswer ): WaitCardId[] {
	switch ( answer ) {
		case 'more_leads':
			return [ 'profile', 'sites', 'marketplace', 'ai' ];
		case 'operations':
			return [ 'sites', 'ai', 'marketplace', 'profile' ];
		case 'ai':
			return [ 'ai', 'sites', 'marketplace', 'profile' ];
		case 'adapt':
			return [ 'ai', 'profile', 'sites', 'marketplace' ];
		default:
			return [ 'sites', 'marketplace', 'profile', 'ai' ];
	}
}
