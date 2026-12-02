import type { HelpCenterFeatureConfig, HelpCenterProduct } from './types';

/** WordPress.com default: all features enabled. */
const wpcomPreset: HelpCenterFeatureConfig = {
	aiDisclosureLine: ( __ ) =>
		/* translators: Tells users they're chatting with AI in the Help Center. "WordPress.com" is the product name; write it the way your language does. */
		__( 'You’re chatting with AI from WordPress.com Support.', __i18n_text_domain__ ),
	header: {
		ellipsisMenu: true,
	},
	chat: {
		enabled: true,
		filterByBotSlug: false,
		hasPremiumSupport: false,
		skipSupportStatus: false,
		zendeskIntegrationKey: null,
		zendeskConversationTags: [],
		humanSupportRouting: null,
	},
	home: {
		recentConversations: true,
	},
	contextualCta: {
		enabled: true,
	},
	moreResources: {
		visible: true,
		supportHistory: true,
		courses: true,
		productUpdates: true,
		supportGuidesUrl: null,
	},
	contactForm: {
		variant: 'standard',
	},
};

/** A4A: chat disabled, no more resources, A4A contact form. */
const a4aPreset: HelpCenterFeatureConfig = {
	header: {
		ellipsisMenu: false,
	},
	chat: {
		enabled: false,
		filterByBotSlug: false,
		hasPremiumSupport: false,
		skipSupportStatus: false,
		zendeskIntegrationKey: null,
		zendeskConversationTags: [],
		humanSupportRouting: null,
	},
	home: {
		recentConversations: false,
	},
	contextualCta: {
		enabled: false,
	},
	moreResources: {
		visible: false,
		supportHistory: false,
		courses: true,
		productUpdates: true,
		supportGuidesUrl: null,
	},
	contactForm: {
		variant: 'a4a',
	},
};

/**
 * WooCommerce.com's staging site and local copies, where merchants' requests for a person are
 * routed for testing before launch (WOOPUBR-2143). They load the same Help Center build as
 * WooCommerce.com.
 */
const WOO_TEST_HOSTS = [ 'staging.woocommerce.com', 'woocommerce.test' ];

const isWooTestSite = () =>
	typeof window !== 'undefined' && WOO_TEST_HOSTS.includes( window.location.hostname );

/** WooCommerce.com: chat enabled with filtered history, Woo docs instead of dotcom-specific links. */
const wooPreset: HelpCenterFeatureConfig = {
	aiDisclosureLine: ( __ ) =>
		/* translators: Tells users they're chatting with AI in the Help Center. "Woo" is the product name; write it the way your language does. */
		__( 'You’re chatting with AI from Woo Support.', __i18n_text_domain__ ),
	header: {
		ellipsisMenu: true,
	},
	chat: {
		enabled: true,
		filterByBotSlug: true,
		// Testing: open to all in sandbox. Production will gate on WordPress.com connection.
		hasPremiumSupport: true,
		skipSupportStatus: true,
		zendeskIntegrationKey: 'woo',
		// Routes the conversation to the Woo queue (Zendesk trigger, WOOPUBR-2382).
		zendeskConversationTags: [ 'woo_support_flow_help_center' ],
		// On for testing on the staging site and local copies only. WooCommerce.com gets it at launch.
		humanSupportRouting: isWooTestSite() ? 'woo' : null,
	},
	home: {
		recentConversations: true,
	},
	contextualCta: {
		enabled: false,
	},
	moreResources: {
		visible: true,
		supportHistory: true,
		courses: false,
		productUpdates: false,
		supportGuidesUrl: 'https://woocommerce.com/docs/',
	},
	contactForm: {
		variant: 'standard',
	},
};

export const PRODUCT_PRESETS: Record< HelpCenterProduct, HelpCenterFeatureConfig > = {
	wpcom: wpcomPreset,
	a4a: a4aPreset,
	woo: wooPreset,
};
