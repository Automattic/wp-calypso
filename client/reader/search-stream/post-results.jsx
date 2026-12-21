import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component } from 'react';
import Stream from 'calypso/reader/stream';
import EmptyContent from './empty';

const defaultTransform = ( item ) => item;

class PostResults extends Component {
	static propTypes = {
		query: PropTypes.string,
		streamKey: PropTypes.string,
		fixedHeaderHeight: PropTypes.number,
	};

	render() {
		const { query, translate } = this.props;
		const emptyContent = () => <EmptyContent query={ query } />;
		const transformStreamItems =
			! query || query === ''
				? ( postKey ) => ( { ...postKey, isRecommendation: true } )
				: defaultTransform;

		return (
			<Stream
				{ ...this.props }
				listName={ translate( 'Search' ) }
				emptyContent={ emptyContent }
				showFollowInHeader
				transformStreamItems={ transformStreamItems }
				isMain={ false }
				fixedHeaderHeight={ this.props.fixedHeaderHeight }
			>
				<div ref={ this.handleStreamMounted } />
			</Stream>
		);
	}
}

export default localize( PostResults );
