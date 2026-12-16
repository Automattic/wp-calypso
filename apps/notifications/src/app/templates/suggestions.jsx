import { notificationSuggestionsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import Suggestions from '../../panel/suggestions/suggestions';

export default function SiteSuggestions( props ) {
	const { data = [] } = useQuery( notificationSuggestionsQuery( props.site ) );
	return <Suggestions { ...props } suggestions={ data } />;
}
