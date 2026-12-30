import { __ } from '@wordpress/i18n';

/**
 * Identifier for a single feature card rendered in the unified connection
 * flow's "What you'll get" section.
 *
 * Most cards are family-level summaries (`a4a`, `woo`, `jetpack`). The
 * `jetpack-*` keys are per-plugin overrides used when *exactly one* Jetpack
 * sub-plugin is active (and the full Jetpack plugin is not) — that single-
 * plugin context lets the card be more specific than the generic family
 * card. The `other` key is the empty-recognized-families fallback.
 *
 * The card key set is consumer-driven: every key is rendered by exactly the
 * same `<FeaturesSection />` component using the data returned from
 * `getFeatureCardData()`.
 */
export type FeatureCardKey =
	| 'migration'
	| 'a4a'
	| 'woo'
	| 'jetpack'
	| 'jetpack-backup'
	| 'jetpack-protect'
	| 'jetpack-boost'
	| 'jetpack-search'
	| 'jetpack-social'
	| 'jetpack-videopress'
	| 'other';

/**
 * Pre-composed copy for a single feature card: the plugin's name and one
 * translator-ready line describing what the connection gives it.
 */
export interface FeatureCardData {
	title: string;
	description: string;
}

/**
 * Resolve the title + description for a feature card.
 *
 * Each description is one line listing the plugin's features, so a card
 * reads the same whichever plugins sit next to it. Descriptions stay in an
 * audience-neutral voice ("the site", no second-person "your") because the
 * same line is shown to site owners and to agencies connecting through A4A.
 * Site-vs-store wording is owned by the surface subtitle (`copy.ts`).
 */
export function getFeatureCardData( key: FeatureCardKey ): FeatureCardData {
	switch ( key ) {
		case 'migration':
			return {
				title: __( 'WordPress.com migration' ),
				description: __(
					'Posts, pages, media, themes, plugins and settings copied to WordPress.com.'
				),
			};
		case 'a4a':
			return {
				title: __( 'Automattic for Agencies' ),
				description: __(
					'Every client site in one dashboard, with real-time site health and security insights, centralized billing, licensing and team access.'
				),
			};

		case 'woo':
			return {
				title: __( 'WooCommerce' ),
				description: __(
					'Orders, payments and analytics on WordPress.com and the Woo mobile app, plus WooPayments.'
				),
			};

		case 'jetpack':
			return {
				title: __( 'Jetpack' ),
				description: __(
					'Real-time backups, security scanning, downtime monitoring, speed optimizations and visitor stats.'
				),
			};

		case 'jetpack-backup':
			return {
				title: __( 'Jetpack VaultPress Backup' ),
				description: __(
					'Real-time, off-site backups of every change, an activity log and one-click restores from any device.'
				),
			};

		case 'jetpack-protect':
			return {
				title: __( 'Jetpack Protect' ),
				description: __(
					'Daily malware and vulnerability scans, threat intelligence updates and brute-force login protection.'
				),
			};

		case 'jetpack-boost':
			return {
				title: __( 'Jetpack Boost' ),
				description: __(
					'One-click speed optimizations, deferred JavaScript and automatic image and CSS optimization.'
				),
			};

		case 'jetpack-search':
			return {
				title: __( 'Jetpack Search' ),
				description: __(
					'Instant, relevant results as visitors type, with filters by tag, category, author and date.'
				),
			};

		case 'jetpack-social':
			return {
				title: __( 'Jetpack Social' ),
				description: __(
					"Auto-publishing to the site's social networks, scheduled shares and resharing of older posts."
				),
			};

		case 'jetpack-videopress':
			return {
				title: __( 'Jetpack VideoPress' ),
				description: __( 'Ad-free video hosting in up to 4K, built into the block editor.' ),
			};

		case 'other':
		default:
			return {
				title: __( 'Your active plugins' ),
				description: __(
					'Plugin features that need a Jetpack connection, with the site and account kept in sync with WordPress.com.'
				),
			};
	}
}

/**
 * Resolve the title + description for a secondary admin connection card.
 *
 * Secondary connections (any user connecting after the site owner) enable
 * a narrower set of features than the owner connection, so each
 * description is a single management-voice line.
 *
 * SSO is intentionally not surfaced here. It is bundled with the full
 * Jetpack plugin only — A4A, Woo, and the individual jetpack-* plugins
 * do not ship it — so listing it on any other card would be incorrect,
 * and singling out the generic Jetpack card with it would break the
 * uniform shape that lets the row scan cleanly.
 *
 * Descriptions read in an audience-neutral voice ("this site", "this store")
 * so the same copy works whether the connecting user is an agency
 * teammate or a site co-owner who happens to care about the feature.
 */
export function getSecondaryFeatureCardData( key: FeatureCardKey ): FeatureCardData {
	switch ( key ) {
		case 'migration':
			return {
				title: __( 'WordPress.com migration' ),
				description: __( 'Help migrate this site to WordPress.com.' ),
			};
		case 'a4a':
			return {
				title: __( 'Automattic for Agencies' ),
				description: __( 'Access the agency dashboard to manage client sites.' ),
			};

		case 'woo':
			return {
				title: __( 'WooCommerce' ),
				description: __( 'Help manage this store — orders, payments, and analytics.' ),
			};

		case 'jetpack':
			return {
				title: __( 'Jetpack' ),
				description: __( 'Access the activity log to track every change on this site.' ),
			};

		case 'jetpack-backup':
			return {
				title: __( 'Jetpack VaultPress Backup' ),
				description: __( 'Monitor backup status and restore from Jetpack Cloud.' ),
			};

		case 'jetpack-protect':
			return {
				title: __( 'Jetpack Protect' ),
				description: __( 'View scan results and security status from Jetpack Cloud.' ),
			};

		case 'jetpack-boost':
			return {
				title: __( 'Jetpack Boost' ),
				description: __( 'View performance scores and optimization status.' ),
			};

		case 'jetpack-search':
			return {
				title: __( 'Jetpack Search' ),
				description: __( 'Manage search settings and customizations from Jetpack Cloud.' ),
			};

		case 'jetpack-social':
			return {
				title: __( 'Jetpack Social' ),
				description: __( 'Publish and schedule social media shares.' ),
			};

		case 'jetpack-videopress':
			return {
				title: __( 'Jetpack VideoPress' ),
				description: __( 'Manage videos and view analytics from Jetpack Cloud.' ),
			};

		case 'other':
		default:
			return {
				title: __( 'Your active plugins' ),
				description: __( 'Keep your site and account in sync with WordPress.com.' ),
			};
	}
}
