import type { AgencyPartnerDirectorySlug } from '../agency/types';

/**
 * Response from POST /wpcom/v2/agency/$agencyId/media.
 */
export interface AgencyMediaUpload {
	asset_type: string;
	attachment_id: number;
	url: string;
	mime: string;
	width: number;
	height: number;
}

/**
 * Body of PUT /wpcom/v2/agency/$agencyId/profile/application.
 */
export interface AgencyPartnerDirectoryApplicationUpdate {
	services: string[];
	products: string[];
	directories: {
		directory: AgencyPartnerDirectorySlug;
		urls: string[];
		note?: string;
	}[];
	feedback_url: string;
	is_published?: boolean;
}
