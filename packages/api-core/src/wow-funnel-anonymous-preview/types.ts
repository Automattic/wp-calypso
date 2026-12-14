/**
 * A preview site made for someone who isn't signed in, held by an app's machine owner until a
 * person claims it. The MCP create tool replies the same way.
 */
export interface AnonymousPreviewSite {
	blog_id: number;
	site_url: string;
	status: 'ready' | 'setting_up';
	/** The share link, which shows the unlaunched site to anyone who has it. Null while setting up. */
	preview_url: string | null;
	/** When the preview is taken down unless someone claims it, in ISO 8601. Null while setting up. */
	expires_at: string | null;
	claim_secret: string;
	/** Opens the claim flow, with the claim secret in its fragment. */
	claim_url: string;
}
