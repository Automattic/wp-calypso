import { Icon, pencil as edit } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { getEditURL } from 'calypso/state/posts/utils';

import './style.scss';

const PostEditButton = ( { post, site, iconSize = 24, onClick } ) => {
	const translate = useTranslate();
	const editUrl = getEditURL( post, site );

	return (
		<a
			className="post-edit-button tooltip"
			href={ editUrl }
			onClick={ onClick }
			data-tooltip={ translate( 'Edit post' ) }
		>
			<Icon icon={ edit } size={ iconSize } className="post-edit-button__icon" />
			<span className="post-edit-button__label">{ translate( 'Edit' ) }</span>
		</a>
	);
};

export default PostEditButton;
