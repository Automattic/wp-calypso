import { Card } from '@automattic/components';
import { PureComponent } from 'react';

class PostPlaceholder extends PureComponent {
	render() {
		/* eslint-disable wpcalypso/jsx-classname-namespace */
		return (
			<Card ref={ this.props.itemRef } className="reader__card is-placeholder" aria-hidden="true">
				<span className="reader__placeholder-icon" />
				<span className="reader__placeholder-byline" />
				<span className="reader__placeholder-title" />
				<span className="reader__placeholder-text" />
				<span className="reader__placeholder-text" />
			</Card>
		);
		/* eslint-enable wpcalypso/jsx-classname-namespace */
	}
}

export default PostPlaceholder;
