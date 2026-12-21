import { PureComponent } from 'react';

export default class ChartLabel extends PureComponent {
	render() {
		const labelStyle = {
			[ this.props.isRtl ? 'right' : 'left' ]: this.props.x + 'px',
			width: this.props.width + 'px',
		};

		return (
			<div className="chart__x-axis-label" style={ labelStyle }>
				{ this.props.label }
			</div>
		);
	}
}
