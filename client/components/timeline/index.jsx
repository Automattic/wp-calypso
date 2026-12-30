import { PureComponent } from 'react';

import './style.scss';

export default class Timeline extends PureComponent {
	render() {
		return <div className="timeline">{ this.props.children }</div>;
	}
}
