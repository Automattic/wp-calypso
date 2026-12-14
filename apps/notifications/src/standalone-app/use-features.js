import { useEffect, useState } from 'react';

export default function useFeatures( wpcom ) {
	const [ features, setFeatures ] = useState( {} );

	useEffect( () => {
		let cancelled = false;
		wpcom.req
			.get( { path: '/read/teams', apiVersion: '1.2' } )
			.then( ( { teams } ) => {
				if ( ! cancelled && teams?.some( ( team ) => team.slug === 'a8c' ) ) {
					setFeatures( { fullView: true, markAsUnread: true, markAllAsRead: true } );
				}
			} )
			.catch( () => {} );

		return () => {
			cancelled = true;
		};
	}, [ wpcom ] );

	return features;
}
