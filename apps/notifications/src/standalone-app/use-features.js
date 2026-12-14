import { useEffect, useState } from 'react';

export default function useFeatures( teamsPromise ) {
	const [ features, setFeatures ] = useState( {} );

	useEffect( () => {
		let cancelled = false;
		teamsPromise
			.then( ( { teams } = {} ) => {
				if ( ! cancelled && teams?.some( ( team ) => team.slug === 'a8c' ) ) {
					setFeatures( { fullView: true, markAsUnread: true, markAllAsRead: true } );
				}
			} )
			.catch( () => {} );

		return () => {
			cancelled = true;
		};
	}, [ teamsPromise ] );

	return features;
}
