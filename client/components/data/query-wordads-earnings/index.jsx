import { Component } from 'react';
import { connect } from 'react-redux';
import { requestWordadsEarnings } from 'calypso/state/wordads/earnings/actions';

class QueryWordadsEarnings extends Component {
	static defaultProps = {
		requestWordadsEarnings: () => {},
	};

	componentDidMount() {
		this.props.requestWordadsEarnings( this.props.siteId );
	}

	componentDidUpdate( prevProps ) {
		if ( this.props.siteId !== prevProps.siteId ) {
			this.props.requestWordadsEarnings( this.props.siteId );
		}
	}

	render() {
		return null;
	}
}

export default connect( null, { requestWordadsEarnings } )( QueryWordadsEarnings );
