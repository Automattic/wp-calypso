/**
 * Development only: a full feed for designing Home's News, Events and Offers, shown when
 * the prototype controls ask for it. Only the Prospect Reports item is real; the rest is
 * sample content.
 */
import PressableBanner from 'calypso/assets/images/a8c-for-agencies/pressable-card-banner.svg';
import SpacefastBanner from './images/spacefast-offer-banner.svg';
import type { Announcement } from '../news/announcements';

const LEARN_MORE = {
	label: 'Learn more',
	url: 'https://automattic.com/for-agencies/',
	isExternal: true,
};

export const SAMPLE_FEED: Announcement[] = [
	{
		id: 'sample-prospect-reports',
		type: 'announcement',
		logo: 'automattic',
		eyebrow: 'Prospect Reports',
		headline: 'Turn a prospect’s homepage into your next pitch',
		subtitle: '',
		description:
			'Audit any public homepage and get a PDF that scores it for first-time visitors and AI agents. Walk into the pitch with specific problems and a clear plan for fixing them, so you win new clients with evidence, not opinions.',
		primaryCta: { label: 'Create a report now', url: '/prospect-reports' },
		when: { kind: 'started', date: '2026-11-12' },
	},
	{
		id: 'sample-spacefast-enterprise',
		type: 'announcement',
		logo: 'spacefast',
		eyebrow: 'Spacefast',
		headline: 'Spacefast Enterprise arrives in January',
		subtitle: '',
		description:
			'Bring Spacefast to your biggest clients, with single sign-on, audit logs and a named contact. Founders Circle agencies get early access in January and help from our team with their first enterprise pitch.',
		primaryCta: { label: 'Join the Founders Circle', url: '/marketplace' },
		when: { kind: 'started', date: '2026-12-04' },
	},
	{
		id: 'sample-php-workers',
		type: 'announcement',
		logo: 'pressable',
		eyebrow: 'Pressable',
		headline: 'Extra PHP workers for busy Pressable sites',
		subtitle: '',
		description:
			'Give a client store more headroom for a sale or a launch, without moving it to a bigger plan. Add workers to any Pressable site from the Marketplace, and remove them when the rush is over.',
		primaryCta: { label: 'See the add-on', url: '/marketplace/hosting/pressable' },
		when: { kind: 'started', date: '2026-12-09' },
	},
	{
		id: 'sample-wpcom-plans',
		type: 'announcement',
		logo: 'wordpress_com',
		eyebrow: 'WordPress.com',
		headline: 'WordPress.com Personal and Premium plans join the Marketplace',
		subtitle: '',
		description:
			'Put smaller client sites on a plan that fits, at agency prices. Personal and Premium sit beside Business and Commerce, so every client site can live on WordPress.com and count toward your tier.',
		primaryCta: { label: 'Browse plans', url: '/marketplace/hosting/wpcom' },
		when: { kind: 'started', date: '2026-12-02' },
	},
	{
		id: 'sample-ai-readiness',
		type: 'event',
		logo: 'vip',
		eyebrow: 'Webinar',
		headline: 'AI readiness: what the 2026 report means for agencies',
		subtitle: '60 minutes',
		description:
			'A live webinar with WordPress VIP and Human Made on how businesses are getting ready for AI, and where agencies fit in.',
		primaryCta: { label: 'Save your seat', url: 'https://wpvip.com/', isExternal: true },
		when: { kind: 'event', date: '2026-12-15T16:00:00Z' },
		place: 'Online',
	},
	{
		id: 'sample-build-off',
		type: 'event',
		logo: 'spacefast',
		eyebrow: 'Spacefast',
		headline: 'The Spacefast Build-Off',
		subtitle: '',
		description: 'Share something you built, and win extra months of Pro.',
		primaryCta: LEARN_MORE,
		when: { kind: 'event', date: '2027-01-12T17:00:00Z' },
		place: 'Online',
	},
	{
		id: 'sample-first-referral',
		type: 'event',
		logo: 'automattic',
		eyebrow: 'Webinar',
		headline: 'Your first referral, step by step',
		subtitle: '',
		description: 'A walkthrough with the partner team.',
		primaryCta: LEARN_MORE,
		when: { kind: 'event', date: '2027-01-21T17:00:00Z' },
		place: 'Webinar',
	},
	{
		id: 'sample-wordcamp-nepal',
		type: 'event',
		logo: 'wordpress',
		eyebrow: 'WordCamp',
		headline: 'WordCamp Nepal 2027',
		subtitle: '',
		description: 'Jan 29–30 in Nepalgunj.',
		primaryCta: { label: 'Learn more', url: 'https://nepal.wordcamp.org/2027/', isExternal: true },
		when: { kind: 'event', date: '2027-01-29T12:00:00Z' },
		place: 'Nepalgunj',
	},
	{
		id: 'sample-agency-day',
		type: 'event',
		logo: 'automattic',
		eyebrow: 'WordCamp Asia',
		headline: 'Agency Day at WordCamp Asia',
		subtitle: '',
		description: 'Our partner meetup in Penang, the day before WordCamp Asia.',
		primaryCta: LEARN_MORE,
		when: { kind: 'event', date: '2027-04-08T12:00:00Z' },
		place: 'Penang',
	},
	{
		id: 'sample-pressable-offer',
		type: 'announcement',
		logo: 'pressable',
		eyebrow: 'Pressable',
		headline: '3 months free on new Pressable plans',
		subtitle: '',
		description:
			'Move a client to a Signature or Premium plan by Jan 31 and the first 3 months are on us. You still earn your 20%.',
		primaryCta: { label: 'See Pressable plans', url: '/marketplace/hosting/pressable' },
		secondaryCta: LEARN_MORE,
		when: { kind: 'ends', date: '2027-01-31' },
		image: PressableBanner,
	},
	{
		id: 'sample-spacefast-offer',
		type: 'announcement',
		logo: 'spacefast',
		eyebrow: 'Spacefast',
		headline: 'A free month of Spacefast Pro',
		subtitle: '',
		description:
			'30 days of Pro with 10 editor seats, and 30 more when you publish your first space. Claim yours by Jan 29.',
		primaryCta: { label: 'Claim your month', url: '/marketplace' },
		secondaryCta: LEARN_MORE,
		when: { kind: 'ends', date: '2027-01-29' },
		image: SpacefastBanner,
	},
];
