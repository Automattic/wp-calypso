import { wpcom } from '../wpcom-fetcher';
import type {
	CreateSiteCommentReplyParams,
	CreateSitePostReplyParams,
	RawSiteCommentLikeMutationResponse,
	SiteComment,
	SiteCommentLikeMutationParams,
	SiteCommentLikeMutationResponse,
} from './types';

const commentPath = ( siteId: number, commentId: number | string ) =>
	`/sites/${ encodeURIComponent( siteId ) }/comments/${ encodeURIComponent( commentId ) }`;

const normalizeLikeMutationResponse = (
	response: RawSiteCommentLikeMutationResponse
): SiteCommentLikeMutationResponse => {
	if ( ! response.success ) {
		throw new Error( 'Unsuccessful site comment like API call' );
	}

	return {
		likeCount: Number( response.like_count ?? 0 ),
	};
};

export const likeSiteComment = async ( {
	siteId,
	commentId,
}: SiteCommentLikeMutationParams ): Promise< SiteCommentLikeMutationResponse > => {
	const response = await wpcom.req.post(
		{
			path: `${ commentPath( siteId, commentId ) }/likes/new`,
			apiVersion: '1.1',
		},
		{}
	);

	return normalizeLikeMutationResponse( response );
};

export const unlikeSiteComment = async ( {
	siteId,
	commentId,
}: SiteCommentLikeMutationParams ): Promise< SiteCommentLikeMutationResponse > => {
	const response = await wpcom.req.post(
		{
			path: `${ commentPath( siteId, commentId ) }/likes/mine/delete`,
			apiVersion: '1.1',
		},
		{}
	);

	return normalizeLikeMutationResponse( response );
};

export const createSiteCommentReply = async ( {
	siteId,
	parentCommentId,
	content,
}: CreateSiteCommentReplyParams ): Promise< SiteComment > =>
	wpcom.req.post(
		{
			path: `${ commentPath( siteId, parentCommentId ) }/replies/new`,
			apiVersion: '1.1',
		},
		{ content }
	);

const postRepliesPath = ( siteId: number, postId: number ) =>
	`/sites/${ encodeURIComponent( siteId ) }/posts/${ encodeURIComponent( postId ) }/replies`;

export const createSitePostReply = async ( {
	siteId,
	postId,
	content,
}: CreateSitePostReplyParams ): Promise< SiteComment > =>
	wpcom.req.post(
		{
			path: `${ postRepliesPath( siteId, postId ) }/new`,
			apiVersion: '1.1',
		},
		{ content }
	);
