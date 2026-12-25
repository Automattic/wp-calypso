export interface SiteCommentAuthor {
	ID?: number;
	name?: string;
	avatar_URL?: string;
	wpcom_login?: string;
	[ key: string ]: unknown;
}

export interface SiteComment {
	ID: number | string;
	author?: SiteCommentAuthor;
	content: string;
	date?: string;
	i_like?: boolean;
	like_count?: number;
	parent?: false | { ID: number | string; [ key: string ]: unknown };
	post?: { ID: number; [ key: string ]: unknown };
	status?: string;
	type?: string;
	URL?: string;
	[ key: string ]: unknown;
}

export interface SiteCommentQueryParams {
	siteId: number;
	commentId: number | string;
}

export interface SiteCommentLikeMutationParams {
	siteId: number;
	commentId: number | string;
}

export interface SiteCommentLikeMutationResponse {
	likeCount: number;
}

export interface RawSiteCommentLikeMutationResponse {
	success?: boolean;
	like_count?: number | string;
}

export interface CreateSiteCommentReplyParams {
	siteId: number;
	content: string;
	parentCommentId: number | string;
}

export interface SitePostRepliesQueryParams {
	siteId: number;
	postId: number;
	status?: string;
	order?: 'ASC' | 'DESC';
	number?: number;
	before?: string;
	after?: string;
	offset?: number;
}

export interface SitePostRepliesResponse {
	comments: SiteComment[];
	found?: number;
}

export interface CreateSitePostReplyParams {
	siteId: number;
	postId: number;
	content: string;
}
