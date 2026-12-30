import { Gridicon } from '@automattic/components';
import clsx from 'clsx';
import { PureComponent } from 'react';

export default class ActivityIcon extends PureComponent {
	render() {
		const { activityIcon, activityStatus } = this.props;
		const classes = clsx(
			'activity-log-item__activity-icon',
			activityStatus && `is-${ activityStatus }`
		);

		return (
			<div className={ classes }>
				<Gridicon icon={ activityIcon } size={ 24 } />
			</div>
		);
	}
}
