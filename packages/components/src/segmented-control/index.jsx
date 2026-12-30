import clsx from 'clsx';
import { Component } from 'react';
import SegmentedControlItem from './item';

import './style.scss';

/** @augments {Component<any>} */
export default class SegmentedControl extends Component {
	static Item = SegmentedControlItem;

	render() {
		const segmentedClasses = {
			'is-compact': this.props.compact,
			'is-primary': this.props.primary,
		};

		return (
			<ul
				className={ clsx( 'segmented-control', segmentedClasses, this.props.className ) }
				style={ this.props.style }
				role="radiogroup"
			>
				{ this.props.children }
			</ul>
		);
	}
}
