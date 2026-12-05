/**
 * @vitest-environment jsdom
 */
import { render, renderHook, screen } from '@testing-library/react';
import { useTeamFields } from '../fields';
import type { TeamMember } from '@automattic/api-core';

describe( 'useTeamFields', () => {
	test( 'renders the Added date outside the dashboard, as classic A4A does', () => {
		const { result } = renderHook( () => useTeamFields() );
		const added = result.current.find( ( field ) => field.id === 'added' );
		const member = { dateAdded: '1765497600' } as TeamMember;

		render( <>{ added?.render?.( { item: member, field: added } ) }</> );

		expect( screen.getByText( 'Dec 12, 2025' ) ).toBeVisible();
	} );
} );
