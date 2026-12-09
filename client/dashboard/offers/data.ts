import { __ } from '@wordpress/i18n';
import type { Offer, OfferCategory } from './types';

/**
 * PLACEHOLDER OFFERS for the local prototype. Discounts, coupons and perks are made up so the
 * surfaces have something realistic to show. Nothing here is wired to billing.
 *
 * The first offer is the default featured offer: the one the Home banner, the splash and the
 * notification all promote.
 */
export function getOffers(): Offer[] {
	return [
		{
			id: 'business-trial',
			category: 'limited-time',
			theme: 'blue',
			creative: 'trial',
			eyebrow: __( 'Free trial' ),
			headline: __( 'Try Business free for 14 days' ),
			discountLabel: '14',
			discountNote: __( 'days free' ),
			summary: __(
				'Staging sites, SSH and SFTP access, and daily backups that run quietly in the background. Try all of it free, and cancel any time before the trial ends.'
			),
			perks: [
				__( 'Staging sites for safe changes' ),
				__( 'SSH and SFTP access' ),
				__( 'Daily backups and malware scanning' ),
				__( 'Priority support from real humans' ),
			],
			ctaLabel: __( 'Start my free trial' ),
			path: '/plans',
			durationHours: 72,
		},
		{
			id: 'business-40',
			category: 'limited-time',
			theme: 'ink',
			creative: 'plan',
			pricing: { plan: __( 'Business' ), was: '$50', now: '$30' },
			eyebrow: __( 'Limited-time offer' ),
			headline: __( 'Go Business and save 40%' ),
			discountLabel: '40%',
			discountNote: __( 'off' ),
			// eslint-disable-next-line @wordpress/i18n-translator-comments -- "% less" is a literal percent sign
			summary: __(
				'Staging sites, SSH and SFTP access, and daily backups that run quietly in the background. Everything you need to grow.'
			),
			perks: [
				__( 'Staging sites for safe changes' ),
				__( 'SSH and SFTP access' ),
				__( 'Daily backups and malware scanning' ),
				__( 'Priority support from real humans' ),
			],
			ctaLabel: __( 'Upgrade to Business' ),
			coupon: 'MSD40',
			path: '/plans',
			durationHours: 48,
		},
		{
			id: 'free-domain',
			category: 'promotion',
			theme: 'paper',
			creative: 'domain',
			eyebrow: __( 'Always on' ),
			headline: __( 'A free domain for your first year' ),
			discountLabel: __( 'FREE' ),
			discountNote: __( 'domain' ),
			summary: __(
				'Pick any annual plan and your custom domain is on us for the first year. Your next site is just a step away.'
			),
			perks: [
				__( 'Any available domain, any extension' ),
				__( 'Privacy protection included' ),
				__( 'Set up in minutes' ),
			],
			ctaLabel: __( 'Choose a plan' ),
			path: '/plans',
			durationHours: 24 * 90,
			evergreen: { sites: 9840, days: 30, what: __( 'sites got a free domain' ) },
		},
		{
			id: 'premium-25',
			category: 'discount',
			theme: 'sand',
			creative: 'plan',
			pricing: { plan: __( 'Premium' ), was: '$20', now: '$15' },
			eyebrow: __( 'Annual plans' ),
			// eslint-disable-next-line @wordpress/i18n-translator-comments -- "% less" is a literal percent sign
			headline: __( 'Premium, for 25% less' ),
			discountLabel: '25%',
			discountNote: __( 'off' ),
			summary: __(
				'Custom fonts, advanced design tools and monetisation. Switch to annual billing and keep the saving.'
			),
			perks: [
				__( 'Advanced design customisation' ),
				__( 'Earn money from your site' ),
				__( 'Email and live chat support' ),
			],
			ctaLabel: __( 'Get 25% off' ),
			coupon: 'MSD25',
			path: '/plans',
			durationHours: 24 * 7,
		},
		{
			id: 'multi-year-55',
			category: 'discount',
			theme: 'ink',
			creative: 'terms',
			eyebrow: __( 'Best value' ),
			headline: __( 'Commit longer, save up to 55%' ),
			discountLabel: '55%',
			discountNote: __( 'up to' ),
			summary: __(
				'Move to a two- or three-year plan and lock in our lowest monthly price. Free domain included.'
			),
			perks: [
				__( 'Lowest price per month' ),
				__( 'Free domain for a year' ),
				__( 'No surprise renewals' ),
			],
			ctaLabel: __( 'See multi-year plans' ),
			path: '/plans',
			durationHours: 24 * 30,
			evergreen: { sites: 4215, days: 30, what: __( 'sites saved with a longer plan' ) },
		},
		{
			id: 'backup-bundle',
			category: 'promotion',
			theme: 'paper',
			creative: 'backup',
			eyebrow: __( 'Bundle' ),
			headline: __( 'Backup and Scan, 30% off together' ),
			discountLabel: '30%',
			discountNote: __( 'off' ),
			summary: __(
				'Real-time backups and malware scanning for every site you run, in one bundle.'
			),
			perks: [
				__( 'Real-time cloud backups' ),
				__( 'Automatic malware scanning' ),
				__( 'One-click restores' ),
			],
			ctaLabel: __( 'Protect my sites' ),
			coupon: 'MSDSAFE30',
			path: '/plans',
			durationHours: 24 * 14,
			evergreen: { sites: 12480, days: 30, what: __( 'sites protected' ) },
		},
		{
			id: 'renew-plan',
			category: 'limited-time',
			theme: 'ink',
			creative: 'renew',
			eyebrow: __( 'Plan expired' ),
			headline: __( 'Renew your plan and bring your site back' ),
			discountLabel: '15%',
			discountNote: __( 'off' ),
			summary: __(
				'Your plan has expired and some features are switched off. Renew today and save 15% on the next term.'
			),
			perks: [
				__( 'Everything on your plan turns back on' ),
				__( '15% off the renewal' ),
				__( 'Keep your domain and your content' ),
			],
			ctaLabel: __( 'Renew my plan' ),
			coupon: 'MSDRENEW15',
			path: '/plans',
			durationHours: 24 * 7,
		},
		{
			id: 'upgrade-business',
			category: 'discount',
			theme: 'blue',
			creative: 'plan',
			pricing: { plan: __( 'Business' ), was: '$50', now: '$40' },
			eyebrow: __( 'Upgrade' ),
			headline: __( 'Step up to Business and save 20%' ),
			discountLabel: '20%',
			discountNote: __( 'off' ),
			summary: __(
				'Staging, SSH and daily backups. Upgrade this site and only pay the difference.'
			),
			perks: [
				__( 'Staging sites for safe changes' ),
				__( 'SSH and SFTP access' ),
				__( 'Daily backups and malware scanning' ),
			],
			ctaLabel: __( 'Upgrade this site' ),
			coupon: 'MSDUP20',
			path: '/plans',
			durationHours: 24 * 10,
		},
		{
			id: 'extra-storage',
			category: 'promotion',
			theme: 'sand',
			creative: 'storage',
			eyebrow: __( 'Add-on' ),
			headline: __( 'More room to grow with extra storage' ),
			discountLabel: '+50GB',
			discountNote: __( 'storage' ),
			summary: __(
				'Add storage to this site without changing your plan. Pay only for what you add.'
			),
			perks: [
				__( 'Instant, no migration needed' ),
				__( 'Add or remove any time' ),
				__( 'Billed with your plan' ),
			],
			ctaLabel: __( 'Add storage' ),
			path: '/add-ons',
			durationHours: 24 * 60,
			evergreen: { sites: 2310, days: 30, what: __( 'sites added storage' ) },
		},
		{
			id: 'pro-email',
			category: 'promotion',
			theme: 'paper',
			creative: 'mailbox',
			eyebrow: __( 'New' ),
			headline: __( 'Professional email, 3 months free' ),
			discountLabel: __( '3 mo' ),
			discountNote: __( 'free' ),
			summary: __( 'Look the part with you@yourdomain.com. Add a mailbox to any domain you own.' ),
			perks: [
				__( 'Your own domain in the address' ),
				__( '30GB of storage per mailbox' ),
				__( 'Works with the apps you already use' ),
			],
			ctaLabel: __( 'Add email' ),
			path: '/emails',
			durationHours: 24 * 21,
			evergreen: { sites: 6920, days: 30, what: __( 'sites added professional email' ) },
		},
	];
}

export const DEFAULT_FEATURED_OFFER_ID = 'business-trial';

export function getOffer( id: string ): Offer {
	const offers = getOffers();
	return offers.find( ( offer ) => offer.id === id ) ?? offers[ 0 ];
}

export function getCategoryLabels(): Record< OfferCategory, string > {
	return {
		'limited-time': __( 'Limited time' ),
		discount: __( 'Discounts' ),
		promotion: __( 'Promotions' ),
	};
}
