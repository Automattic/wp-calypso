import { Gridicon } from '@automattic/components';
import { PureComponent } from 'react';

export default class ActivityActorIcon extends PureComponent {
	render() {
		const { icon } = this.props;

		return (
			<div className="activity-log-item__activity-actor">
				<Gridicon icon={ icon } size={ 18 } />
			</div>
		);
	}
}
