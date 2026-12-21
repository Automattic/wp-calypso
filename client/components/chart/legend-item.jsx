import { FormLabel } from '@automattic/components';
import { PureComponent } from 'react';
import FormInputCheckbox from 'calypso/components/forms/form-checkbox';

export default class ChartLegendItem extends PureComponent {
	clickHandler = () => {
		this.props.changeHandler( this.props.attr );
	};

	render() {
		return (
			<li className="chart__legend-option">
				<FormLabel className="chart__legend-label is-selectable">
					<FormInputCheckbox
						checked={ this.props.checked }
						className="chart__legend-checkbox"
						onChange={ this.clickHandler }
					/>
					<span className={ this.props.className } />
					{ this.props.label }
				</FormLabel>
			</li>
		);
	}
}
