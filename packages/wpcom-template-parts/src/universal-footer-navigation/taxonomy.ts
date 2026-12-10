import { __ } from '@wordpress/i18n';
import type { PureFooterProps } from '../types';

type LocalizeUrl = NonNullable< PureFooterProps[ 'localizeUrl' ] >;

export interface FooterLink {
	slug: string;
	label: string;
	url: string;
	/** Renders the label inside the external-link chevron span, like the twin. */
	chevron?: boolean;
	/** The twin tags the CCPA privacy-notice link with data-is-ccpa-dnsd. */
	isCcpaNotice?: boolean;
}

export interface FooterColumn {
	id: 'products' | 'ai' | 'features' | 'resources' | 'help' | 'support' | 'company';
	title: string;
	links: FooterLink[];
}

interface GetFooterColumnsArgs {
	localizeUrl: LocalizeUrl;
	locale?: string;
	isLoggedIn?: boolean;
}

// The 2026 redesign's footer taxonomy.
// Keep in sync with the WPCOM twin in wp-content/a8c-plugins/wpcom-global-nav/.
export function getFooterColumns2026( {
	localizeUrl,
	locale,
	isLoggedIn,
}: GetFooterColumnsArgs ): FooterColumn[] {
	return [
		{
			id: 'products',
			title: __( 'Products', __i18n_text_domain__ ),
			links: [
				{
					slug: 'website-builder',
					label: __( 'Websites', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/website-builder/' ),
				},
				{
					slug: 'create-blog',
					label: __( 'Blog', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/create-blog/' ),
				},
				{
					slug: 'ai-website-builder-footer',
					label: __( 'AI website builder', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/ai-website-builder/' ),
				},
				{
					slug: 'newsletter',
					label: __( 'Newsletter', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/newsletter/' ),
				},
				{
					slug: 'ecommerce',
					label: __( 'Ecommerce', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/ecommerce/' ),
				},
				{
					slug: 'hosting',
					label: __( 'Managed hosting', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/hosting/' ),
				},
				{
					slug: 'agencies',
					label: __( 'Agency hosting', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/for-agencies/' ),
				},
				{
					slug: 'vip',
					label: __( 'WordPress VIP', __i18n_text_domain__ ),
					url: 'https://wpvip.com/',
					chevron: true,
				},
				{
					slug: 'domains',
					label: __( 'Domains', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/domains/' ),
				},
				{
					slug: 'site-migration',
					label: __( 'Site migration', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/move/' ),
				},
				{
					slug: 'affiliates',
					label: __( 'Affiliate program', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/affiliates/' ),
				},
				{
					slug: 'email',
					label: __( 'Professional email', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/professional-email/' ),
				},
			],
		},
		{
			id: 'ai',
			title: __( 'AI', __i18n_text_domain__ ),
			links: [
				{
					slug: 'ai-tools',
					label: __( 'AI tools', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/ai/' ),
				},
				{
					slug: 'ai-mcp',
					label: 'MCP',
					url: localizeUrl( 'https://wordpress.com/ai/mcp/' ),
				},
				{
					slug: 'ai-wordpress-agent',
					label: __( 'WordPress Agent', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/ai/wordpress-agent/' ),
				},
				{
					slug: 'wp-studio',
					label: __( 'WordPress Studio', __i18n_text_domain__ ),
					url: 'https://developer.wordpress.com/studio/',
					chevron: true,
				},
			],
		},
		{
			id: 'features',
			title: __( 'Features', __i18n_text_domain__ ),
			links: [
				{
					slug: 'themes',
					label: __( 'Themes', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/themes', locale, isLoggedIn ),
				},
				{
					slug: 'plugins',
					label: __( 'Plugins', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/plugins', locale, isLoggedIn ),
				},
				{
					slug: 'patterns',
					label: __( 'Patterns', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/patterns', locale, isLoggedIn ),
				},
			],
		},
		{
			id: 'resources',
			title: __( 'Resources', __i18n_text_domain__ ),
			links: [
				{
					slug: 'blog-support',
					label: __( 'Latest news', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/blog/' ),
				},
				{
					slug: 'reader',
					label: __( 'Browse blogs', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/discover' ),
				},
				{
					slug: 'business-name-generator',
					label: __( 'Business name generator', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/business-name-generator/' ),
				},
				{
					slug: 'logo-maker',
					label: __( 'Logo generator', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/logo-maker/' ),
				},
				{
					slug: 'website-design-service',
					label: __( 'Hire an expert', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/website-design-service/' ),
				},
				{
					slug: 'education-program',
					label: __( 'Education program', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/education/', locale, isLoggedIn ),
				},
				{
					slug: 'dev-resources',
					label: __( 'Developer resources', __i18n_text_domain__ ),
					url: 'https://developer.wordpress.com/',
					chevron: true,
				},
			],
		},
		{
			id: 'support',
			title: __( 'Support', __i18n_text_domain__ ),
			links: [
				{
					slug: 'support-center',
					label: __( 'Support center', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/support/' ),
				},
				{
					slug: 'guides',
					label: __( 'Guides', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/support/guides/' ),
				},
				{
					slug: 'courses',
					label: __( 'Courses', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/support/courses/' ),
				},
				{
					slug: 'forums',
					label: __( 'Forums', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/forums/' ),
				},
				{
					slug: 'contact',
					label: __( 'Contact', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/support/contact/' ),
				},
			],
		},
		{
			id: 'company',
			title: __( 'Company', __i18n_text_domain__ ),
			links: [
				{
					slug: 'about',
					label: __( 'About', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/about/' ),
				},
				{
					slug: 'accessibility',
					label: __( 'Accessibility', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/accessibility/' ),
				},
				{
					slug: 'security',
					label: __( 'Security', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/support/security/' ),
				},
				// The sitemap page is English-only.
				...( locale === 'en'
					? [
							{
								slug: 'sitemap',
								label: __( 'Sitemap', __i18n_text_domain__ ),
								url: 'https://wordpress.com/sitemap/',
							},
						]
					: [] ),
				{
					slug: 'status',
					label: __( 'Status', __i18n_text_domain__ ),
					url: 'https://automatticstatus.com/',
					chevron: true,
				},
				{
					slug: 'compare',
					label: __( 'Compare', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/compare/' ),
				},
				{
					slug: 'careers',
					label: __( 'Careers', __i18n_text_domain__ ),
					url: 'https://automattic.com/work-with-us/',
					chevron: true,
				},
				{
					slug: 'press',
					label: __( 'Press', __i18n_text_domain__ ),
					url: localizeUrl( 'https://wordpress.com/press/' ),
				},
			],
		},
	];
}
