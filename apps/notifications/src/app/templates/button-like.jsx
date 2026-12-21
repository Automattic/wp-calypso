import { __ } from '@wordpress/i18n';
import { starEmpty, starFilled, thumbsUp } from '@wordpress/icons';
import { connect } from 'react-redux';
import { getReferenceId } from '../../panel/helpers/notes';
import { setLikeStatus } from '../../panel/state/notes/thunks/index';
import { useAppContext } from '../context';
import ActionButton from './action-button';

const getStar = ( isLiked ) => ( isLiked ? starFilled : starEmpty );

// eslint-disable-next-line no-shadow
const LikeButton = ( { commentId, isLiked, isMinimal, note, setLikeStatus } ) => {
	const { client } = useAppContext();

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
			onToggle={ () =>
				setLikeStatus(
					note.id,
					getReferenceId( note, 'site' ),
					getReferenceId( note, 'post' ),
					getReferenceId( note, 'comment' ),
					! isLiked,
					client
				)
			}
			text={ isLiked ? __( 'Liked' ) : __( 'Like' ) }
			title={ title }
		/>
	);
};

export default connect( null, { setLikeStatus } )( LikeButton );
