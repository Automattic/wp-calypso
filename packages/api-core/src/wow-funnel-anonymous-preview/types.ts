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
	/**
	 * Opens the claim flow. The claim secret isn't in the reply: the response sets it in an HttpOnly
	 * cookie, `wpcom_preview_claim_<blog_id>`, that the claim request reads.
	 */
	claim_url: string;
}

export interface AnonymousPreviewGuestLink {
	/** Opens the preview once, signed in as a read-only guest. */
	guest_url: string;
	/** When the link stops working if unused, in ISO 8601. */
	expires_at: string;
}
