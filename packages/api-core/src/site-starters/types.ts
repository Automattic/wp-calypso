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

/**
 * The WordPress.com theme a starter is built on.
 */
export interface SiteStarterTheme {
	slug: string;
	/**
	 * The theme's English name.
	 */
	name: string;
	/**
	 * The canonical English theme page URL; add the locale prefix on the frontend.
	 */
	link: string;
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
	/**
	 * Null, or missing from older responses, when the starter isn't based on a theme.
	 */
	theme?: SiteStarterTheme | null;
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

/**
 * The backend can add a type before the frontend knows it, so skip questions of any other type.
 */
export type SiteStarterQuestionType = 'text' | 'textarea';

/**
 * Something the starter asks the user before their agent customizes the site. Text fields are plain
 * text, possibly empty.
 */
export interface SiteStarterQuestion {
	/**
	 * Answers are keyed by it. It doesn't change when the label is edited.
	 */
	id: string;
	type: SiteStarterQuestionType;
	label: string;
	help: string;
	placeholder: string;
	required: boolean;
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
	 * Null, or missing from older responses, when the starter isn't based on a theme.
	 */
	theme?: SiteStarterTheme | null;
	/**
	 * In the order to ask them; empty when there are none.
	 */
	questions: SiteStarterQuestion[];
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
