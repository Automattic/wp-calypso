import { PureComponent } from 'react';
import { TourContext } from '../context';

export default class ConditionalBlock extends PureComponent {
	static contextType = TourContext;

	render() {
		const { isValid } = this.context;

		if ( ! isValid( this.props.when ) ) {
			return null;
		}

		return this.props.children;
	}
}
