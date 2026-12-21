import { Component } from 'react';

export default class QueryCountries extends Component {
	componentDidMount() {
		this.props.requestCountries();
	}

	render() {
		return null;
	}
}
