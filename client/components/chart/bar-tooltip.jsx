import clsx from 'clsx';
import { PureComponent } from 'react';

export default class ChartBarTooltip extends PureComponent {
	render() {
		return (
			<li className={ clsx( 'module-content-list-item', this.props.className ) }>
				<span className="chart__tooltip-wrapper wrapper">
					<span className="chart__tooltip-value value">{ this.props.value }</span>
					<span className="chart__tooltip-label label">
						{ this.props.icon || null }
						{ this.props.label }
					</span>
				</span>
			</li>
		);
	}
}
