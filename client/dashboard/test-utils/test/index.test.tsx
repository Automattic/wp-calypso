/**
 * @vitest-environment jsdom
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { renderLoaded } from '..';

const reply = ( data: string ) =>
	new Promise< string >( ( resolve ) => setTimeout( () => resolve( data ), 30 ) );

function Plan() {
	const { data } = useQuery( { queryKey: [ 'plan' ], queryFn: () => reply( 'Business' ) } );
	return <p>{ data }</p>;
}

function Owner() {
	const { data } = useSuspenseQuery( { queryKey: [ 'owner' ], queryFn: () => reply( 'Ada' ) } );
	return (
		<>
			<p>{ data }</p>
			<Plan />
		</>
	);
}

function Site() {
	const { data } = useSuspenseQuery( { queryKey: [ 'site' ], queryFn: () => reply( 'My site' ) } );
	return (
		<>
			<h1>{ data }</h1>
			<Owner />
		</>
	);
}

describe( 'renderLoaded', () => {
	test( 'shows data from queries that start one after another', async () => {
		await renderLoaded( <Site /> );

		expect( screen.getByRole( 'heading', { name: 'My site' } ) ).toBeVisible();
		expect( screen.getByText( 'Ada' ) ).toBeVisible();
		expect( screen.getByText( 'Business' ) ).toBeVisible();
	} );
} );
