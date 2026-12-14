import { useEffect, useState } from 'react';

const hostFeatures = new URLSearchParams( document.location.search )
	.get( 'features' )
	?.split( ',' );
const explicitFeatures =
	hostFeatures === undefined
		? null
		: {
				viewSettings: hostFeatures.includes( 'view-settings' ),
				markAsUnread: hostFeatures.includes( 'mark-as-unread' ),
				markAllAsRead: hostFeatures.includes( 'mark-all-as-read' ),
				fullView: hostFeatures.includes( 'full-view' ),
			};

export default function useFeatures( wpcom ) {
	const [ features, setFeatures ] = useState( explicitFeatures ?? {} );

	useEffect( () => {
		if ( explicitFeatures !== null ) {
			return;
		}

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
