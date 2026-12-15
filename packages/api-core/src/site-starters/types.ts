export interface SiteStarterImage {
	url: string;
	alt: string;
	width: number;
	height: number;
}

export interface SiteStarterGalleryImage extends SiteStarterImage {
	id: number;
}

export interface SiteStarterCategory {
	slug: string;
	name: string;
	parent: string | null;
	count: number;
}

export interface SiteStarterSummary {
	id: number;
	slug: string;
	title: string;
	excerpt: string;
	image: SiteStarterImage | null;
	/**
	 * Category term slugs.
	 */
	categories: string[];
	modified: string;
}

export interface SiteStartersResponse {
	starters: SiteStarterSummary[];
	/**
	 * The full category tree, returned on every list call.
	 */
	categories: SiteStarterCategory[];
	total: number;
	locale: string;
}

export interface SiteStarter {
	id: number;
	slug: string;
	title: string;
	excerpt: string;
	/**
	 * Rendered HTML.
	 */
	content: string;
	/**
	 * Never rendered on the starter page.
	 */
	user_prompt: string;
	preview_url: string;
	/**
	 * The cover, followed by the current gallery.
	 */
	images: SiteStarterGalleryImage[];
	categories: Pick< SiteStarterCategory, 'slug' | 'name' >[];
	/**
	 * The canonical English URL; add the locale prefix on the frontend.
	 */
	link: string;
	modified: string;
	locale: string;
}

export interface SiteStarterResponse {
	starter: SiteStarter;
}
