import { Gridicon } from '@automattic/components';
import { PureComponent } from 'react';

export default class ActivityMedia extends PureComponent {
	render() {
		const { icon, thumbnail, fullImage, name, className } = this.props;
		/* eslint-disable wpcalypso/jsx-classname-namespace */
		return (
			<div className={ className }>
				{ icon && <Gridicon icon={ icon } size={ 48 } /> }
				{ thumbnail && <img src={ thumbnail } alt={ name } className="is-thumbnail" /> }
				{ fullImage && <img src={ fullImage } alt={ name } className="is-full-width" /> }
			</div>
		);
		/* eslint-enable wpcalypso/jsx-classname-namespace */
	}
}
