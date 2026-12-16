import { connect } from 'react-redux';
import actions from '../state/actions';
import getSiteSuggestions from '../state/selectors/get-site-suggestions';
import Suggestions from './suggestions';

export default connect(
	( state, { site } ) => ( {
		suggestions: getSiteSuggestions( state, site ),
	} ),
	{
		fetchSuggestions: actions.suggestions.fetchSuggestions,
	}
)( Suggestions );
