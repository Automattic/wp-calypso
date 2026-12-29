import type { SmoochIntegrationKey } from '@automattic/zendesk-client';

/**
 * Nested feature configuration for the help center.
 * Each key maps to a UI area; each value controls visibility or behavior.
 */
export type HelpCenterFeatureConfig = {
	/**
	 * The chat's AI disclosure line, as one full sentence passed to `__()`. A product without one
	 * gets the generic line.
	 */
	aiDisclosureLine?: ( __: ( text: string, domain?: string ) => string ) => string;
	header: {
		/** Show the ellipsis menu (New chat, Support history, Sound notifications). */
		ellipsisMenu: boolean;
	};
	chat: {
		/** Allow access to the live chat/Odie assistant. */
		enabled: boolean;
		/** Filter chat history to only show conversations matching the current bot slug. */
		filterByBotSlug: boolean;
		/** Treat the user as having premium support (bypass eligibility checks). */
		hasPremiumSupport: boolean;
		/** Skip fetching support status. */
		skipSupportStatus: boolean;
		/** Key into `SMOOCH_INTEGRATION_ID_CUSTOM` selecting a dedicated Zendesk messaging integration. Null uses the default. */
		zendeskIntegrationKey: SmoochIntegrationKey | null;
		/** Tags written on the Zendesk conversation at escalation, for routing triggers. */
		zendeskConversationTags: string[];
		/** Asks questions and routes requests for a human with this product's table. Null starts a chat. */
		humanSupportRouting: 'woo' | null;
		/** Under AI answers, show how many sources there are, with an icon, next to the message actions. False shows "Sources" on the right. */
		sourcesCount: boolean;
		/** In Support history, show the AI icon on AI chats and the Woo logo on Happiness chats. False shows who wrote first. */
		historyChatTypeIcons: boolean;
	};
	home: {
		/** Show the recent conversations section on the home screen. */
		recentConversations: boolean;
	};
	contextualCta: {
		/** Render the contextual CTAs served by the support-status endpoint. */
		enabled: boolean;
	};
	moreResources: {
		/** Show the entire More Resources section. */
		visible: boolean;
		/** Show the "Support history" link. */
		supportHistory: boolean;
		/** Show the "Courses" external link. */
		courses: boolean;
		/** Show the "Product updates" external link. */
		productUpdates: boolean;
		/** URL for the "Support guides" external link. Null to hide. */
		supportGuidesUrl: string | null;
	};
	contactForm: {
		/** Which contact form variant to use. */
		variant: 'standard' | 'a4a';
	};
	article: {
		/** Open guides in a wider panel, with a button in the header to shrink and expand it. */
		expandable: boolean;
		/** Show "Support guide" in the header. Screen readers get it either way. */
		headerTitle: boolean;
		/** Link to the guide's own page from an icon in the header instead of under its title. */
		openPageInHeader: boolean;
		/** Show the footer with "Get help" under guides. */
		contactButton: boolean;
		/** Open a guide's links to other pages in a new tab, so they don't replace the page the Help Center is on. */
		linksInNewTab: boolean;
	};
};

/**
 * Product identifier for the help center.
 * Each product gets a preset feature configuration.
 */
export type HelpCenterProduct = 'wpcom' | 'a4a' | 'woo';
