import { TimeSince } from '@automattic/components';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import UserAvatar from 'calypso/blocks/user-avatar';
import { stripHTML, decodeEntities } from 'calypso/lib/formatting';
import type { SiteComment } from '@automattic/api-core';

import './comment-preview.scss';

interface CommentPreviewProps {
	comment: SiteComment;
	onOpen: () => void;
	onReply?: () => void;
	onCancel: () => void;
	isReplying: boolean;
}

export function getCommentPreviewText( comment: SiteComment ) {
	return decodeEntities(
		stripHTML( ( comment.content || '' ).replace( /<\/(?:p|li)>|<br\s*\/?>/gi, ' ' ) )
	).trim();
}

export function CommentPreview( {
	comment,
	onOpen,
	onReply,
	onCancel,
	isReplying,
}: CommentPreviewProps ) {
	const translate = useTranslate();
	return (
		<div className="comment-preview">
			<UserAvatar user={ comment.author } size={ 24 } />
			<Button
				__next40pxDefaultSize
				variant="link"
				className="comment-preview__open"
				onClick={ onOpen }
				title={ translate( 'View discussion' ) }
			>
				<span dir="auto">
					<strong>
						{ decodeEntities( comment.author?.name || '' ) || translate( 'Anonymous' ) }
					</strong>{ ' ' }
					{ getCommentPreviewText( comment ) }
				</span>
			</Button>
			{ comment.date && (
				<span className="comment-preview__time">
					<TimeSince date={ comment.date } />
				</span>
			) }
			{ onReply && (
				<Button
					__next40pxDefaultSize
					variant="link"
					className="comment-preview__reply"
					onClick={ isReplying ? onCancel : onReply }
					aria-expanded={ isReplying }
				>
					{ isReplying ? translate( 'Cancel' ) : translate( 'Reply' ) }
				</Button>
			) }
		</div>
	);
}
