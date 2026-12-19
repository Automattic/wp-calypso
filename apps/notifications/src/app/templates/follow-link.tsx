import { notificationFollowMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import { useState } from 'react';
import { reportRequestError } from '../../panel/helpers/log-error';
import { bumpStat } from '../../panel/rest-client/bump-stat';

export const followStatTypes = {
	comment: 'note_commented_post',
	comment_like: 'note_liked_comment',
	like: 'note_liked_post',
	follow: 'note_followed',
	reblog: 'note_reblog_post',
};

export const FollowLink = ( {
	site,
	noteType,
	isFollowing: initialIsFollowing,
}: {
	site: number;
	noteType: keyof typeof followStatTypes;
	isFollowing: boolean;
} ) => {
	const [ isFollowing, setIsFollowing ] = useState( initialIsFollowing );
	const { mutate, isPending } = useMutation( notificationFollowMutation( site ) );

	function toggleFollowStatus() {
		if ( isPending ) {
			return;
		}

		setIsFollowing( ! isFollowing );
		mutate( ! isFollowing, {
			onSuccess: ( data ) => setIsFollowing( data.is_following ),
			onError: ( error ) => {
				setIsFollowing( isFollowing );
				reportRequestError( 'follow', error );
			},
		} );

		if ( isFollowing ) {
			bumpStat( 'notes-click-action', 'unfollow' );
		} else {
			bumpStat( {
				'notes-click-action': 'follow',
				follow_source: followStatTypes[ noteType ],
			} );
		}
	}

	return (
		<button type="button" className="wpnc__follow-link" onClick={ toggleFollowStatus }>
			{ isFollowing ? __( 'Subscribed' ) : __( 'Subscribe' ) }
			{ isFollowing && <Icon icon={ check } size={ 16 } /> }
		</button>
	);
};

export default FollowLink;
