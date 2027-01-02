/* eslint-disable @typescript-eslint/no-explicit-any */

import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';
import SeoDescriptionPicker from './seo-description-picker';

const mockEditPost = vi.fn();
const mockRevealSidebarField = vi.fn().mockResolvedValue( true );
let mockCurrentMeta: Record< string, string > | undefined;
let mockPostType = 'post';

vi.mock( '../utils/reveal-sidebar-field', () => ( {
	revealSidebarField: ( ...args: unknown[] ) => mockRevealSidebarField( ...args ),
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: ( store: string ) => {
		if ( store === 'core/editor' ) {
			return { editPost: mockEditPost };
		}
		return {};
	},
	useSelect: ( mapSelect: any ) =>
		mapSelect( ( store: string ) => {
			if ( store === 'core/editor' ) {
				return {
					getCurrentPostType: () => mockPostType,
					getEditedPostAttribute: ( attr: string ) =>
						attr === 'meta' ? mockCurrentMeta : undefined,
				};
			}
			return {};
		} ),
} ) );

describe( 'SeoDescriptionPicker', () => {
	beforeEach( () => {
		mockPostType = 'post';
		mockEditPost.mockClear();
		mockRevealSidebarField.mockClear();
		mockCurrentMeta = undefined;
	} );

	const descriptions = [
		{
			description: 'Learn how to start a vegetable garden with easy beginner steps.',
			explanation: 'a',
		},
		{
			description: 'A simple beginner guide to planning and planting your first garden.',
			explanation: 'b',
		},
	];

	it( 'reveals the SEO panel once a description is applied', () => {
		render( <SeoDescriptionPicker descriptions={ descriptions } /> );

		fireEvent.click( screen.getByText( descriptions[ 0 ].description ) );

		expect( mockRevealSidebarField ).toHaveBeenCalledWith( 'seo' );
	} );

	it.each( [ 'post', 'page' ] )( 'names the edited %s in its intro', ( postType ) => {
		mockPostType = postType;
		render( <SeoDescriptionPicker descriptions={ descriptions } /> );
		expect(
			screen.getByText( `Choose an SEO description for your ${ postType }:` )
		).toBeInTheDocument();
	} );

	it( 'renders every suggested SEO description', () => {
		render( <SeoDescriptionPicker descriptions={ descriptions } /> );
		expect( screen.getByText( descriptions[ 0 ].description ) ).toBeInTheDocument();
		expect( screen.getByText( descriptions[ 1 ].description ) ).toBeInTheDocument();
	} );

	it( 'writes the chosen description to the advanced_seo_description meta on click', () => {
		render( <SeoDescriptionPicker descriptions={ descriptions } /> );
		fireEvent.click( screen.getByText( descriptions[ 0 ].description ) );
		expect( mockEditPost ).toHaveBeenCalledWith( {
			meta: { advanced_seo_description: descriptions[ 0 ].description },
		} );
	} );

	it( 'highlights the applied option and calls onComplete', () => {
		const onComplete = vi.fn();
		render( <SeoDescriptionPicker descriptions={ descriptions } onComplete={ onComplete } /> );
		const button = screen
			.getByText( descriptions[ 1 ].description )
			.closest( 'button' ) as HTMLButtonElement;
		fireEvent.click( button );
		expect( button ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( onComplete ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'marks the option matching the current SEO description meta as applied on mount', () => {
		mockCurrentMeta = { advanced_seo_description: descriptions[ 0 ].description };
		render( <SeoDescriptionPicker descriptions={ descriptions } /> );
		const applied = screen
			.getByText( descriptions[ 0 ].description )
			.closest( 'button' ) as HTMLButtonElement;
		expect( applied ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( screen.getByText( 'SEO description updated.' ) ).toBeInTheDocument();
	} );

	it.each( [
		[ 'omitted', undefined ],
		[ 'not an array', 'text' as any ],
		[
			'an array of invalid entries',
			[ null, {}, { description: 7 }, { description: '  ' } ] as any,
		],
	] )( 'renders nothing when the options are %s, instead of throwing', ( _label, descriptions ) => {
		// History strips the picker options to save tokens, and a malformed
		// payload can carry unusable entries. Mirrors usePickerVariations.
		const { container } = render( <SeoDescriptionPicker descriptions={ descriptions } /> );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'skips invalid entries and renders the valid options', () => {
		const mixed = [ null, {}, { description: 7 }, { description: 'Valid description.' } ] as any;
		render( <SeoDescriptionPicker descriptions={ mixed } /> );
		expect( screen.getByText( 'Valid description.' ) ).toBeInTheDocument();
		expect( screen.getAllByRole( 'button' ) ).toHaveLength( 1 );
	} );
} );
