import { Component } from 'react';
import { connect } from 'react-redux';
import { requestKeyringConnections } from 'calypso/state/sharing/keyring/actions';
import { isKeyringConnectionsFetching } from 'calypso/state/sharing/keyring/selectors';

class QueryKeyringConnections extends Component {
	static defaultProps = {
		forceRefresh: false,
	};

	componentDidMount() {
		if ( ! this.props.isRequesting ) {
			this.props.requestKeyringConnections( this.props.forceRefresh );
		}
	}

	render() {
		return null;
	}
}

export default connect(
	( state ) => ( {
		isRequesting: isKeyringConnectionsFetching( state ),
	} ),
	{ requestKeyringConnections }
)( QueryKeyringConnections );
