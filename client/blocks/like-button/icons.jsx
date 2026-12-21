import { Gridicon } from '@automattic/components';

const LikeIcons = ( { size = 24 } ) => (
	<span className="like-button__like-icons">
		<Gridicon icon="star" size={ size } />
		<Gridicon icon="star-outline" size={ size } />
	</span>
);

export default LikeIcons;
