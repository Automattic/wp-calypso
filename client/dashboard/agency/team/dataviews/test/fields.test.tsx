/**
 * @vitest-environment jsdom
 */
import { render, renderHook, screen } from '@testing-library/react';
import { useTeamFields } from '../fields';
import type { TeamMember } from '@automattic/api-core';
import type { NormalizedField } from '@wordpress/dataviews';

describe( 'useTeamFields', () => {
	test( 'renders the Added date outside the dashboard, as classic A4A does', () => {
		const { result } = renderHook( () => useTeamFields() );
		const added = result.current.find( ( field ) => field.id === 'added' );
		const Cell = added?.render;
		if ( ! added || ! Cell ) {
			throw new Error( 'The Added field has no render' );
		}
		const member = { dateAdded: '1765497600' } as TeamMember;

		render( <Cell item={ member } field={ added as NormalizedField< TeamMember > } /> );

		expect( screen.getByText( 'Dec 12, 2025' ) ).toBeVisible();
	} );
} );
