import { Component } from 'react';
import { TourContext } from '../context';

export default class Tour extends Component {
	static contextType = TourContext;

	render() {
		const { children } = this.props;
		const { step } = this.context;
		const nextStep = Array.isArray( children )
			? children.find( ( stepComponent ) => stepComponent.props.name === step )
			: children;

		return nextStep || null;
	}
}
