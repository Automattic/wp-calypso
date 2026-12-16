import { __ } from '@wordpress/i18n';
import { starEmpty, starFilled, thumbsUp } from '@wordpress/icons';
import PropTypes from 'prop-types';
import ActionButton from './action-button';
import { useLikeNote } from './use-note-mutations';

const getStar = ( isLiked ) => ( isLiked ? starFilled : starEmpty );

const LikeButton = ( { commentId, isLiked, isMinimal, note } ) => {
	const toggleLike = useLikeNote( note );
	let title;

	if ( isLiked ) {
		if ( commentId ) {
			title = __( 'Remove like from comment' );
		} else {
			title = __( 'Remove like from post' );
		}
	} else if ( commentId ) {
		title = __( 'Like comment' );
	} else {
		title = __( 'Like post' );
	}

	return (
		<ActionButton
			icon={ isMinimal ? getStar( isLiked ) : thumbsUp }
			isMinimal={ isMinimal }
			isActive={ isLiked }
			hotkey="l"
			onToggle={ () => toggleLike( ! isLiked ) }
			text={ isLiked ? __( 'Liked' ) : __( 'Like' ) }
			title={ title }
		/>
	);
};

LikeButton.propTypes = {
	commentId: PropTypes.number,
	isLiked: PropTypes.bool.isRequired,
	isMinimal: PropTypes.bool,
	note: PropTypes.object.isRequired,
};

export default LikeButton;
