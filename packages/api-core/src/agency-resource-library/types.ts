/**
 * The enablement taxonomy used by the v2 resources endpoint.
 *
 * Every value is a stable slug rather than a display string: the client owns
 * the translated labels, so renaming a label never breaks a saved filter.
 */
export type AgencyResourceProduct =
	| 'automattic-for-agencies'
	| 'jetpack'
	| 'pressable'
	| 'woocommerce'
	| 'wordpress-com'
	| 'wordpress-org'
	| 'wordpress-vip';

export type AgencyResourceStage = 'learn' | 'sell' | 'manage' | 'grow';

export type AgencyResourceAudience = 'all' | 'developer' | 'business' | 'client';

/**
 * The resource hub's content types. A new one means updating this list, so
 * derive filter options from the response rather than from it, and give any
 * slug-keyed lookup a fallback: the API is not validated against this union at
 * runtime.
 */
export type AgencyResourceContentType =
	| 'battlecard'
	| 'case-study'
	| 'checklist'
	| 'guide'
	| 'one-pager'
	| 'slide-deck'
	| 'talk-track'
	| 'technical-brief'
	| 'video'
	| 'webinar';

/** The kind of file the resource is, and a filter axis of its own. */
export type AgencyResourceFormat = 'pdf' | 'slides' | 'doc' | 'spreadsheet' | 'video' | 'webpage';

/**
 * A single resource from the enablement hub, as returned by
 * GET /wpcom/v2/agency/resources/v2.
 */
export interface AgencyEnablementResource {
	id: number;
	name: string;
	description: string;

	/**
	 * The resource itself: the file for a PDF or deck, the page for a webpage,
	 * the watch URL for a video.
	 */
	external_url: string;

	/**
	 * An image of the resource, such as a document's first page or a still from
	 * a video, shown in its details. Cards are built from `product`,
	 * `content_type` and `name` instead.
	 */
	thumbnail_url: string | null;

	product: AgencyResourceProduct;
	/** Expected on every resource, but null where one was published without it. */
	stage: AgencyResourceStage | null;
	audience: AgencyResourceAudience | null;
	content_type: AgencyResourceContentType | null;
	format: AgencyResourceFormat | null;

	/** Surfaced first in every view. Labelled "Top resource" in the UI. */
	is_featured: boolean;
	/** Shown in the Library's "Recommended for you" row. */
	is_recommended: boolean;
	created_at: string;
}

export interface AgencyEnablementResourcesResponse {
	results: AgencyEnablementResource[];
}

/**
 * An agency opening a resource, recorded against the agency.
 */
export interface AgencyResourceEvent {
	resource_id: number;
	resource_name: string;
}

export interface AgencyResourceEventResponse {
	status: 'success';
}
