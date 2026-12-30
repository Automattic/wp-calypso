import { Component } from 'react';
import { connect } from 'react-redux';
import { requestThemeFilters } from 'calypso/state/themes/actions';

export class QueryThemeFilters extends Component {
	componentDidMount() {
		this.props.requestThemeFilters( this.props.locale );
	}

	componentDidUpdate( prevProps ) {
		if ( prevProps.locale !== this.props.locale ) {
			this.props.requestThemeFilters( this.props.locale );
		}
	}

	render() {
		return null;
	}
}

export default connect( null, { requestThemeFilters } )( QueryThemeFilters );
